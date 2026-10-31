package storage

import (
	"context"
	"io"
)

// StorageClient defines the interface for object streaming I/O with MinIO / S3.
type StorageClient interface {
	// StreamUpload streams directly from an io.Reader to MinIO object storage without buffering in memory.
	StreamUpload(ctx context.Context, bucket, key string, body io.Reader, contentType string) error

	// StreamDownload returns an io.ReadCloser streaming directly from MinIO object storage.
	StreamDownload(ctx context.Context, bucket, key string) (io.ReadCloser, error)

	// DeleteObject removes an object (used during cleanup on worker crashes).
	DeleteObject(ctx context.Context, bucket, key string) error
}
