package config

import (
	"errors"
	"log"
	"os"
	"strconv"
	"strings"
)

const (
	defaultJWTSecret     = "change-me-in-production-32chars!"
	DefaultAdminPassword = "admin123"
	minJWTSecretLength   = 32
	minAdminPasswordLen  = 12
)

// knownDefaultSecrets are published in this repository and must never sign
// production tokens.
var knownDefaultSecrets = map[string]bool{
	defaultJWTSecret:          true,
	"change-me-in-production": true,
}

// Private, loopback and carrier-grade NAT ranges used by platform load
// balancers. Trusting only these makes the client IP the right-most public
// address in X-Forwarded-For, which a client cannot forge.
var defaultTrustedProxies = []string{
	"127.0.0.0/8", "::1/128",
	"10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16",
	"100.64.0.0/10", "fc00::/7",
}

type Config struct {
	MongoURI      string
	DBName        string
	ServerPort    string
	JWTSecret     string
	AdminEmail    string
	AdminPassword string
	FrontendURL   string

	// Production is true when GIN_MODE=release.
	Production     bool
	AllowSignup    bool
	TrustedProxies []string
	// ClientIPHeader, if set, is a header the edge proxy fills with the real
	// client IP (e.g. CF-Connecting-IP); it overrides X-Forwarded-For.
	ClientIPHeader string

	// Optional outbound reminders and password-reset emails.
	SMTPHost         string
	SMTPPort         string
	SMTPUsername     string
	SMTPPassword     string
	SMTPFrom         string
	TelegramBotToken string
}

func Load() *Config {
	production := os.Getenv("GIN_MODE") == "release"
	return &Config{
		MongoURI:      getEnv("MONGO_URI", "mongodb://localhost:27017"),
		DBName:        getEnv("DB_NAME", "investment_tracker"),
		ServerPort:    getEnv("SERVER_PORT", "8080"),
		JWTSecret:     getEnv("JWT_SECRET", defaultJWTSecret),
		AdminEmail:    getEnv("ADMIN_EMAIL", "admin@investtrack.com"),
		AdminPassword: getEnv("ADMIN_PASSWORD", DefaultAdminPassword),
		FrontendURL:   getEnv("FRONTEND_URL", "http://localhost:5173"),

		Production:     production,
		AllowSignup:    getBool("ALLOW_SIGNUP", !production),
		TrustedProxies: getList("TRUSTED_PROXIES", defaultTrustedProxies),
		ClientIPHeader: os.Getenv("CLIENT_IP_HEADER"),

		SMTPHost:         os.Getenv("SMTP_HOST"),
		SMTPPort:         getEnv("SMTP_PORT", "587"),
		SMTPUsername:     os.Getenv("SMTP_USERNAME"),
		SMTPPassword:     os.Getenv("SMTP_PASSWORD"),
		SMTPFrom:         os.Getenv("SMTP_FROM"),
		TelegramBotToken: os.Getenv("TELEGRAM_BOT_TOKEN"),
	}
}

// Validate rejects settings that are unsafe to run in production.
func (c *Config) Validate() error {
	weak := knownDefaultSecrets[c.JWTSecret] || len(c.JWTSecret) < minJWTSecretLength
	if !weak {
		return nil
	}
	if c.Production {
		return errors.New("JWT_SECRET must be set to a random value of at least 32 characters in production")
	}
	log.Println("WARNING: using a weak or default JWT_SECRET; set a random 32+ character value before deploying")
	return nil
}

// WeakAdminPassword reports whether an admin password is the published default
// or too short to seed a production admin account with.
func WeakAdminPassword(pw string) bool {
	return pw == DefaultAdminPassword || len(pw) < minAdminPasswordLen
}

func getEnv(key, fallback string) string {
	if val := os.Getenv(key); val != "" {
		return val
	}
	return fallback
}

func getBool(key string, fallback bool) bool {
	val := os.Getenv(key)
	if val == "" {
		return fallback
	}
	b, err := strconv.ParseBool(val)
	if err != nil {
		log.Printf("WARNING: %s=%q is not a boolean; using %v", key, val, fallback)
		return fallback
	}
	return b
}

// getList parses a comma-separated list; "none" yields an empty list.
func getList(key string, fallback []string) []string {
	val := strings.TrimSpace(os.Getenv(key))
	if val == "" {
		return fallback
	}
	if strings.EqualFold(val, "none") {
		return []string{}
	}
	var out []string
	for _, item := range strings.Split(val, ",") {
		if item = strings.TrimSpace(item); item != "" {
			out = append(out, item)
		}
	}
	return out
}
