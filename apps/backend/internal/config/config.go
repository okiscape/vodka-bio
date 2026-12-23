package config

import (
	"os"
	"strconv"
	"time"
)

type Config struct {
	Host string
	Port int

	Domain     string
	AdminToken string

	DBHost     string
	DBPort     int
	DBName     string
	DBUser     string
	DBPassword string
	DBSSLMode  string

	GalleryDir string
	BannersDir string

	GitHubToken                 string
	GitHubUsername              string
	GitHubFrontendContainerName string
	GitHubBackendContainerName  string

	ListenBrainzUsername string
	LastfmUsername       string
	LastfmAPIKey         string

	ShoutCooldownMS int64

	ShutdownTimeout time.Duration
}

func Load() Config {
	port, _ := strconv.Atoi(envOr("PORT", "5000"))
	dbPort, _ := strconv.Atoi(envOr("DB_PORT", "5432"))
	shoutCooldownMS := os.Getenv("SHOUT_COOLDOWN_MS")
	if shoutCooldownMS == "" {
		shoutCooldownMS = os.Getenv("SHOUTS_COOLDOWN_MS")
	}
	shoutCooldown, _ := strconv.ParseInt(envOrValue(shoutCooldownMS, "60000"), 10, 64)
	shutdownSec, _ := strconv.Atoi(envOr("SHUTDOWN_TIMEOUT_SEC", "15"))

	return Config{
		Host: envOr("HOST", "0.0.0.0"),
		Port: port,

		Domain:     os.Getenv("DOMAIN"),
		AdminToken: os.Getenv("ADMIN_TOKEN"),

		DBHost:     envOr("DB_HOST", "localhost"),
		DBPort:     dbPort,
		DBName:     envOr("DB_NAME", "okiscape"),
		DBUser:     envOr("DB_USER", "okiscape"),
		DBPassword: os.Getenv("DB_PASSWORD"),
		DBSSLMode:  envOr("DB_SSLMODE", "disable"),

		GalleryDir: envOr("GALLERY_DIR", "/app/store/gallery"),
		BannersDir: envOr("BANNERS_DIR", "/app/store/banners"),

		GitHubToken:                 os.Getenv("GITHUB_TOKEN"),
		GitHubUsername:              os.Getenv("GITHUB_USERNAME"),
		GitHubFrontendContainerName: os.Getenv("GITHUB_FRONTEND_CONTAINER_NAME"),
		GitHubBackendContainerName:  os.Getenv("GITHUB_BACKEND_CONTAINER_NAME"),

		ListenBrainzUsername: os.Getenv("LISTENBRAINZ_USERNAME"),
		LastfmUsername:       os.Getenv("LASTFM_USERNAME"),
		LastfmAPIKey:         os.Getenv("LASTFM_API_KEY"),

		ShoutCooldownMS: shoutCooldown,

		ShutdownTimeout: time.Duration(shutdownSec) * time.Second,
	}
}

func envOr(key, fallback string) string {
	return envOrValue(os.Getenv(key), fallback)
}

func envOrValue(v, fallback string) string {
	if v != "" {
		return v
	}
	return fallback
}
