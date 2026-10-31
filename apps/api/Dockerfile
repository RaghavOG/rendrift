# Multi-stage Dockerfile for Rendrift Go Microservices
# Build target: api | planner | worker | packager | aggregator

FROM golang:1.22-alpine AS builder

WORKDIR /src

# Download dependencies
COPY go.mod ./
# Note: go.sum will be added once dependencies are pulled
RUN go mod download || true

COPY . .

ARG SERVICE=api
RUN CGO_ENABLED=0 GOOS=linux go build -ldflags="-w -s" -o /bin/service ./cmd/${SERVICE}

# Runtime stage
FROM alpine:3.19

RUN apk add --no-cache ca-certificates tzdata ffmpeg

WORKDIR /app
COPY --from=builder /bin/service /app/service

USER nobody:nobody

ENTRYPOINT ["/app/service"]
