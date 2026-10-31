package main

import (
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestHandleHealth(t *testing.T) {
	srv := &Server{}
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	w := httptest.NewRecorder()

	srv.handleHealth(w, req)

	res := w.Result()
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", res.StatusCode)
	}

	var data map[string]string
	if err := json.NewDecoder(res.Body).Decode(&data); err != nil {
		t.Fatalf("failed to decode json: %v", err)
	}

	if data["status"] != "ok" || data["service"] != "rendrift-api" {
		t.Errorf("unexpected health response payload: %+v", data)
	}
}

func TestHandleUpload_InvalidPayload(t *testing.T) {
	srv := &Server{}
	// Send plain text instead of multipart form data
	req := httptest.NewRequest(http.MethodPost, "/api/v1/upload", strings.NewReader("not a multipart body"))
	req.Header.Set("Content-Type", "text/plain")
	w := httptest.NewRecorder()

	srv.handleUpload(w, req)

	res := w.Result()
	defer res.Body.Close()

	if res.StatusCode != http.StatusBadRequest {
		t.Errorf("expected status 400 Bad Request for non-multipart payload, got %d", res.StatusCode)
	}
}

func TestCORSHeaders(t *testing.T) {
	srv := &Server{}
	mux := http.NewServeMux()
	mux.HandleFunc("GET /test", func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusOK)
	})

	handler := srv.corsMiddleware(mux)

	// Pre-flight OPTIONS request
	req := httptest.NewRequest(http.MethodOptions, "/test", nil)
	w := httptest.NewRecorder()

	handler.ServeHTTP(w, req)

	res := w.Result()
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Errorf("expected 200 for OPTIONS pre-flight, got %d", res.StatusCode)
	}

	if w.Header().Get("Access-Control-Allow-Origin") != "*" {
		t.Errorf("missing Access-Control-Allow-Origin header")
	}
}

func TestHandleListWorkers_NilRedis(t *testing.T) {
	srv := &Server{}
	req := httptest.NewRequest(http.MethodGet, "/api/v1/workers", nil)
	w := httptest.NewRecorder()

	srv.handleListWorkers(w, req)

	res := w.Result()
	defer res.Body.Close()

	if res.StatusCode != http.StatusOK {
		t.Fatalf("expected status 200, got %d", res.StatusCode)
	}

	var workers []WorkerNodeResponse
	if err := json.NewDecoder(res.Body).Decode(&workers); err != nil {
		t.Fatalf("failed to decode response: %v", err)
	}

	if len(workers) != 0 {
		t.Errorf("expected 0 workers when Redis is nil, got %d", len(workers))
	}
}

func TestHandleRetryJob_MissingDB(t *testing.T) {
	srv := &Server{}
	req := httptest.NewRequest(http.MethodPost, "/api/v1/jobs/test-job-id/retry", nil)
	req.SetPathValue("jobId", "test-job-id")
	w := httptest.NewRecorder()

	srv.handleRetryJob(w, req)

	res := w.Result()
	defer res.Body.Close()

	if res.StatusCode != http.StatusServiceUnavailable {
		t.Errorf("expected status 503 when db is nil, got %d", res.StatusCode)
	}
}
