package config

import (
	"os"
	"strconv"
)

// Config holds the application configuration loaded from environment variables.
type Config struct {
	Port         string
	Env          string
	DatabaseURL  string
	RedisURL     string
	RedisHost    string
	RedisPort    string
	MinioEndpoint string
	MinioBucket  string
	MinioUser    string
	MinioPass    string
	MinioUseSSL  bool
	KafkaBrokers string
	KafkaClientID string
}

// Load reads configuration from environment variables or returns defaults.
func Load() *Config {
	useSSL, _ := strconv.ParseBool(getEnv("MINIO_USE_SSL", "false"))

	return &Config{
		Port:          getEnv("PORT", "8080"),
		Env:           getEnv("ENV", "development"),
		DatabaseURL:   getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/rendrift?sslmode=disable"),
		RedisURL:      getEnv("REDIS_URL", "redis://localhost:6379"),
		RedisHost:     getEnv("REDIS_HOST", "localhost"),
		RedisPort:     getEnv("REDIS_PORT", "6379"),
		MinioEndpoint: getEnv("MINIO_ENDPOINT", "localhost:9000"),
		MinioBucket:   getEnv("MINIO_BUCKET", "rendrift"),
		MinioUser:     getEnv("MINIO_ROOT_USER", "minioadmin"),
		MinioPass:     getEnv("MINIO_ROOT_PASSWORD", "minioadmin"),
		MinioUseSSL:   useSSL,
		KafkaBrokers:  getEnv("KAFKA_BROKERS", "localhost:9092"),
		KafkaClientID: getEnv("KAFKA_CLIENT_ID", "rendrift"),
	}
}

func getEnv(key, defaultVal string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return defaultVal
}
