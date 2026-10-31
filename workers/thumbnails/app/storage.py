"""
S3 / MinIO storage client for Python Thumbnail Worker.
Uses Boto3 configured with custom MinIO endpoints and credentials.
"""

import os
import boto3
from botocore.client import Config
import logging

logger = logging.getLogger("rendrift-thumbnail-storage")


class S3Storage:
    def __init__(self):
        self.endpoint = os.getenv("MINIO_ENDPOINT", "localhost:9000")
        if not self.endpoint.startswith("http://") and not self.endpoint.startswith("https://"):
            use_ssl = os.getenv("MINIO_USE_SSL", "false").lower() == "true"
            prefix = "https://" if use_ssl else "http://"
            self.endpoint = prefix + self.endpoint

        self.bucket = os.getenv("MINIO_BUCKET", "rendrift")
        self.access_key = os.getenv("MINIO_ROOT_USER", "minioadmin")
        self.secret_key = os.getenv("MINIO_ROOT_PASSWORD", "minioadmin")

        self.s3_client = boto3.client(
            "s3",
            endpoint_url=self.endpoint,
            aws_access_key_id=self.access_key,
            aws_secret_access_key=self.secret_key,
            config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
            region_name="us-east-1",
        )

    def download_to_file(self, source_key: str, local_path: str):
        """Downloads source video from MinIO to a temporary local path for OpenCV inspection."""
        logger.info(f"Downloading {source_key} from bucket {self.bucket} -> {local_path}")
        self.s3_client.download_file(self.bucket, source_key, local_path)

    def upload_bytes(self, key: str, image_bytes: bytes, content_type: str = "image/jpeg"):
        """Streams thumbnail bytes directly to MinIO object key."""
        logger.debug(f"Uploading thumbnail: {key} ({len(image_bytes)} bytes)")
        self.s3_client.put_object(
            Bucket=self.bucket,
            Key=key,
            Body=image_bytes,
            ContentType=content_type,
        )
