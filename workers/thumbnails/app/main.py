"""
Rendrift Thumbnail Worker (Python + OpenCV Sidecar)
Runs completely independently from the Go transcoding workers.
Extracts frames, computes Laplacian variance (sharpness score) and brightness,
selects the optimal frame, and uploads to MinIO/S3.
"""

import os
import sys
import json
import logging
from typing import Dict, Any

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("rendrift-thumbnail-worker")

def main():
    kafka_brokers = os.getenv("KAFKA_BROKERS", "localhost:9092")
    minio_endpoint = os.getenv("MINIO_ENDPOINT", "localhost:9000")
    minio_bucket = os.getenv("MINIO_BUCKET", "rendrift")
    
    logger.info("Initializing Thumbnail Worker Sidecar...")
    logger.info(f"Targeting Kafka: {kafka_brokers}, MinIO: {minio_endpoint}/{minio_bucket}")
    logger.info("Ready to consume media.tasks.queued for thumbnail extraction.")

if __name__ == "__main__":
    main()
