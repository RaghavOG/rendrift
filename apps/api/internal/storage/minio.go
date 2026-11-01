package storage

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log"
	"strings"

	"github.com/aws/aws-sdk-go-v2/aws"
	awsconfig "github.com/aws/aws-sdk-go-v2/config"
	"github.com/aws/aws-sdk-go-v2/credentials"
	"github.com/aws/aws-sdk-go-v2/feature/s3/manager"
	"github.com/aws/aws-sdk-go-v2/service/s3"
	s3types "github.com/aws/aws-sdk-go-v2/service/s3/types"
	"github.com/raghav/rendrift/apps/api/internal/config"
)

// MediaObject encapsulates metadata and stream body for zero-buffer media playback.
type MediaObject struct {
	Body          io.ReadCloser
	ContentLength int64
	ContentType   string
	ContentRange  string
	ETag          string
	StatusCode    int
}

// StorageClient defines the interface for object streaming I/O with MinIO / S3.
type StorageClient interface {
	// StreamUpload streams directly from an io.Reader to MinIO without buffering in memory.
	StreamUpload(ctx context.Context, bucket, key string, body io.Reader, contentType string) error

	// StreamDownload returns an io.ReadCloser streaming directly from MinIO.
	StreamDownload(ctx context.Context, bucket, key string) (io.ReadCloser, error)

	// GetObjectStream fetches an object with optional HTTP Range header support.
	GetObjectStream(ctx context.Context, bucket, key string, rangeHeader string) (*MediaObject, error)

	// DeleteObject removes an object (used during cleanup on worker crashes).
	DeleteObject(ctx context.Context, bucket, key string) error

	// EnsureBucketExists creates the bucket if it does not already exist.
	EnsureBucketExists(ctx context.Context, bucket string) error
}

type s3Storage struct {
	client   *s3.Client
	uploader *manager.Uploader
}

// NewS3Storage initializes an S3 client configured for local MinIO or AWS S3.
func NewS3Storage(ctx context.Context, cfg *config.Config) (StorageClient, error) {
	endpoint := cfg.MinioEndpoint
	if !strings.HasPrefix(endpoint, "http://") && !strings.HasPrefix(endpoint, "https://") {
		if cfg.MinioUseSSL {
			endpoint = "https://" + endpoint
		} else {
			endpoint = "http://" + endpoint
		}
	}

	customResolver := aws.EndpointResolverWithOptionsFunc(func(service, region string, options ...interface{}) (aws.Endpoint, error) {
		return aws.Endpoint{
			URL:               endpoint,
			HostnameImmutable: true,
			SigningRegion:     "us-east-1",
		}, nil
	})

	awsCfg, err := awsconfig.LoadDefaultConfig(ctx,
		awsconfig.WithRegion("us-east-1"),
		awsconfig.WithEndpointResolverWithOptions(customResolver),
		awsconfig.WithCredentialsProvider(credentials.NewStaticCredentialsProvider(
			cfg.MinioUser,
			cfg.MinioPass,
			"",
		)),
	)
	if err != nil {
		return nil, fmt.Errorf("failed to load AWS/MinIO config: %w", err)
	}

	client := s3.NewFromConfig(awsCfg, func(o *s3.Options) {
		o.UsePathStyle = true // Required for MinIO
	})

	uploader := manager.NewUploader(client, func(u *manager.Uploader) {
		u.PartSize = 10 * 1024 * 1024 // 10MB chunk streaming buffer
		u.Concurrency = 2
	})

	storage := &s3Storage{
		client:   client,
		uploader: uploader,
	}

	// Auto-provision bucket if connected
	if err := storage.EnsureBucketExists(ctx, cfg.MinioBucket); err != nil {
		log.Printf("[Storage] Warning: bucket check/creation deferred (%v)", err)
	}

	return storage, nil
}

// StreamUpload streams data directly from io.Reader to MinIO without in-memory buffering.
func (s *s3Storage) StreamUpload(ctx context.Context, bucket, key string, body io.Reader, contentType string) error {
	if contentType == "" {
		contentType = "application/octet-stream"
	}

	_, err := s.uploader.Upload(ctx, &s3.PutObjectInput{
		Bucket:      aws.String(bucket),
		Key:         aws.String(key),
		Body:        body,
		ContentType: aws.String(contentType),
	})
	if err != nil {
		return fmt.Errorf("failed to stream upload to %s/%s: %w", bucket, key, err)
	}

	return nil
}

// StreamDownload returns a streaming reader directly from MinIO.
func (s *s3Storage) StreamDownload(ctx context.Context, bucket, key string) (io.ReadCloser, error) {
	out, err := s.client.GetObject(ctx, &s3.GetObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return nil, fmt.Errorf("failed to stream download from %s/%s: %w", bucket, key, err)
	}

	return out.Body, nil
}

// GetObjectStream fetches an object from S3/MinIO with optional HTTP Range header support.
func (s *s3Storage) GetObjectStream(ctx context.Context, bucket, key string, rangeHeader string) (*MediaObject, error) {
	input := &s3.GetObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(key),
	}
	if rangeHeader != "" {
		input.Range = aws.String(rangeHeader)
	}

	out, err := s.client.GetObject(ctx, input)
	if err != nil {
		return nil, fmt.Errorf("failed to get object stream %s/%s: %w", bucket, key, err)
	}

	var cl int64
	if out.ContentLength != nil {
		cl = *out.ContentLength
	}
	ct := "application/octet-stream"
	if out.ContentType != nil && *out.ContentType != "" {
		ct = *out.ContentType
	}
	cr := ""
	if out.ContentRange != nil {
		cr = *out.ContentRange
	}
	etag := ""
	if out.ETag != nil {
		etag = *out.ETag
	}

	status := 200
	if rangeHeader != "" && cr != "" {
		status = 206 // Partial Content
	}

	return &MediaObject{
		Body:          out.Body,
		ContentLength: cl,
		ContentType:   ct,
		ContentRange:  cr,
		ETag:          etag,
		StatusCode:    status,
	}, nil
}

// DeleteObject deletes an object key.
func (s *s3Storage) DeleteObject(ctx context.Context, bucket, key string) error {
	_, err := s.client.DeleteObject(ctx, &s3.DeleteObjectInput{
		Bucket: aws.String(bucket),
		Key:    aws.String(key),
	})
	if err != nil {
		return fmt.Errorf("failed to delete object %s/%s: %w", bucket, key, err)
	}
	return nil
}

// EnsureBucketExists checks if the bucket exists and creates it if missing.
func (s *s3Storage) EnsureBucketExists(ctx context.Context, bucket string) error {
	_, err := s.client.HeadBucket(ctx, &s3.HeadBucketInput{
		Bucket: aws.String(bucket),
	})
	if err == nil {
		return nil // Bucket already exists
	}

	var notFound *s3types.NotFound
	if errors.As(err, &notFound) || strings.Contains(err.Error(), "NotFound") || strings.Contains(err.Error(), "404") {
		log.Printf("[Storage] Bucket '%s' not found. Creating bucket...", bucket)
		_, createErr := s.client.CreateBucket(ctx, &s3.CreateBucketInput{
			Bucket: aws.String(bucket),
		})
		if createErr != nil {
			return fmt.Errorf("failed to create bucket '%s': %w", bucket, createErr)
		}
		log.Printf("[Storage] Bucket '%s' created successfully.", bucket)
		return nil
	}

	return err
}
