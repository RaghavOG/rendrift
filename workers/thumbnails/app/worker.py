"""
Kafka Consumer Worker for Thumbnail Generation and Scoring.
Pulls tasks from media.tasks.queued, extracts frames via OpenCV,
scores quality, uploads to MinIO, and publishes completion events.
"""

import os
import sys
import json
import time
import tempfile
import logging
from datetime import datetime, timezone
import cv2

from kafka import KafkaConsumer, KafkaProducer
from .scorer import FrameQualityScorer
from .storage import S3Storage

logger = logging.getLogger("rendrift-thumbnail-worker")


class ThumbnailWorker:
    def __init__(self):
        self.kafka_brokers = os.getenv("KAFKA_BROKERS", "localhost:9092").split(",")
        self.topic_tasks_queued = "media.tasks.queued"
        self.topic_tasks_completed = "media.tasks.completed"
        self.topic_tasks_failed = "media.tasks.failed"

        self.storage = S3Storage()
        self.running = True

        logger.info(f"Connecting to Kafka brokers: {self.kafka_brokers}")
        self.producer = KafkaProducer(
            bootstrap_servers=self.kafka_brokers,
            value_serializer=lambda v: json.dumps(v).encode("utf-8"),
            key_serializer=lambda k: k.encode("utf-8") if k else None,
        )

    def process_task(self, task_data: dict):
        """Processes a single thumbnail task."""
        job_id = task_data.get("jobId")
        task_id = task_data.get("taskId")
        source_key = task_data.get("sourceKey")
        duration_s = float(task_data.get("durationS", 10.0))

        logger.info(f"Starting thumbnail task: Job {job_id}, Task {task_id}, Source {source_key}")
        start_time = time.time()

        temp_dir = tempfile.mkdtemp()
        temp_video_path = os.path.join(temp_dir, f"source_{job_id}.mp4")

        try:
            # 1. Download source file from MinIO
            self.storage.download_to_file(source_key, temp_video_path)

            # 2. Extract frames via OpenCV
            cap = cv2.VideoCapture(temp_video_path)
            if not cap.isOpened():
                raise RuntimeError(f"OpenCV could not open video stream: {temp_video_path}")

            fps = cap.get(cv2.CAP_PROP_FPS) or 25.0
            total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            actual_duration = total_frames / fps if total_frames > 0 else duration_s

            logger.info(f"Video opened: {total_frames} frames, {fps:.1f} fps, {actual_duration:.1f}s duration")

            # Extract 1 frame every 2 seconds, with a minimum of 4 candidates and maximum of 12
            sample_interval_sec = max(2.0, actual_duration / 10.0)
            sample_interval_frames = int(fps * sample_interval_sec) or 25

            candidates = []
            frame_idx = 0
            candidate_counter = 1

            while cap.isOpened() and frame_idx < total_frames:
                cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
                ret, frame = cap.read()
                if not ret or frame is None:
                    break

                score, metrics = FrameQualityScorer.evaluate_frame(frame)
                timestamp_sec = round(frame_idx / fps, 2)

                # Encode frame to JPEG
                _, encoded_jpeg = cv2.imencode(".jpg", frame, [int(cv2.IMWRITE_JPEG_QUALITY), 90])
                jpeg_bytes = encoded_jpeg.tobytes()

                # Upload individual frame
                frame_key = f"media/{job_id}/thumb/{candidate_counter:04d}.jpg"
                self.storage.upload_bytes(frame_key, jpeg_bytes)

                candidates.append({
                    "id": f"{candidate_counter:04d}",
                    "key": frame_key,
                    "timestamp": timestamp_sec,
                    "score": score,
                    "bytes": jpeg_bytes,
                    "metrics": metrics,
                })

                logger.debug(f"Frame {candidate_counter} at {timestamp_sec}s scored: {score}")

                candidate_counter += 1
                frame_idx += sample_interval_frames

            cap.release()

            if not candidates:
                raise RuntimeError("No valid frames could be extracted from video")

            # 3. Select best frame based on composite score
            best_candidate = max(candidates, key=lambda c: c["score"])
            best_key = f"media/{job_id}/thumb/best.jpg"
            self.storage.upload_bytes(best_key, best_candidate["bytes"])

            elapsed_ms = int((time.time() - start_time) * 1000)
            logger.info(
                f"Thumbnail scoring complete in {elapsed_ms}ms! "
                f"Selected frame {best_candidate['id']} at {best_candidate['timestamp']}s (score: {best_candidate['score']})"
            )

            # 4. Publish completion event to media.tasks.completed
            completed_event = {
                "jobId": job_id,
                "taskId": task_id,
                "taskType": "thumbnail",
                "outputKey": best_key,
                "durationMs": elapsed_ms,
                "ts": datetime.now(timezone.utc).isoformat(),
            }
            self.producer.send(self.topic_tasks_completed, key=job_id, value=completed_event)
            self.producer.flush()

        except Exception as e:
            logger.error(f"Thumbnail task failed: {e}", exc_info=True)
            failed_event = {
                "jobId": job_id,
                "taskId": task_id,
                "taskType": "thumbnail",
                "error": str(e),
                "attempts": 1,
                "retryable": True,
                "ts": datetime.now(timezone.utc).isoformat(),
            }
            self.producer.send(self.topic_tasks_failed, key=job_id, value=failed_event)
            self.producer.flush()

        finally:
            # Clean up temporary disk files
            if os.path.exists(temp_video_path):
                try:
                    os.remove(temp_video_path)
                    os.rmdir(temp_dir)
                except Exception:
                    pass

    def run(self):
        """Starts the Kafka polling consumer loop."""
        logger.info(f"Subscribing to topic: {self.topic_tasks_queued} (group: thumbnail-workers)")
        consumer = KafkaConsumer(
            self.topic_tasks_queued,
            bootstrap_servers=self.kafka_brokers,
            group_id="rendrift-thumbnail-workers",
            auto_offset_reset="earliest",
            enable_auto_commit=True,
            value_deserializer=lambda m: json.loads(m.decode("utf-8")),
        )

        logger.info("Thumbnail Worker listening for tasks...")
        for msg in consumer:
            if not self.running:
                break

            task_data = msg.value
            task_type = task_data.get("taskType")

            # Only process thumbnail tasks (transcode tasks are handled by Go workers)
            if task_type == "thumbnail":
                self.process_task(task_data)

    def stop(self):
        logger.info("Stopping Thumbnail Worker...")
        self.running = False
        self.producer.close()
