package config

import (
	"strings"
	"testing"
)

func TestValidateRejectsWeakSecretsInProduction(t *testing.T) {
	strong := strings.Repeat("s", 32)
	cases := []struct {
		name       string
		production bool
		secret     string
		wantErr    bool
	}{
		{"built-in default", true, defaultJWTSecret, true},
		{"compose default", true, "change-me-in-production", true},
		{"too short", true, strings.Repeat("s", 31), true},
		{"strong", true, strong, false},
		{"default allowed in development", false, defaultJWTSecret, false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			cfg := &Config{Production: tc.production, JWTSecret: tc.secret}
			if err := cfg.Validate(); (err != nil) != tc.wantErr {
				t.Errorf("Validate() error = %v, wantErr %v", err, tc.wantErr)
			}
		})
	}
}

func TestLoadDefaultsDependOnEnvironment(t *testing.T) {
	t.Setenv("ALLOW_SIGNUP", "")
	t.Setenv("TRUSTED_PROXIES", "")

	t.Setenv("GIN_MODE", "release")
	prod := Load()
	if !prod.Production || prod.AllowSignup {
		t.Errorf("release mode: Production=%v AllowSignup=%v, want true/false", prod.Production, prod.AllowSignup)
	}
	if len(prod.TrustedProxies) == 0 {
		t.Error("expected default trusted proxy ranges")
	}

	t.Setenv("GIN_MODE", "debug")
	dev := Load()
	if dev.Production || !dev.AllowSignup {
		t.Errorf("debug mode: Production=%v AllowSignup=%v, want false/true", dev.Production, dev.AllowSignup)
	}

	t.Setenv("GIN_MODE", "release")
	t.Setenv("ALLOW_SIGNUP", "true")
	t.Setenv("TRUSTED_PROXIES", " 10.1.0.0/16 , 192.0.2.7 ")
	custom := Load()
	if !custom.AllowSignup {
		t.Error("ALLOW_SIGNUP=true should enable signup in production")
	}
	if got := strings.Join(custom.TrustedProxies, ","); got != "10.1.0.0/16,192.0.2.7" {
		t.Errorf("TrustedProxies = %q", got)
	}

	t.Setenv("TRUSTED_PROXIES", "none")
	if p := Load().TrustedProxies; len(p) != 0 {
		t.Errorf("TRUSTED_PROXIES=none should trust no proxies, got %v", p)
	}
}

func TestWeakAdminPassword(t *testing.T) {
	for pw, want := range map[string]bool{
		"admin123":             true,
		"short-pass1":          true,
		"a-long-enough-secret": false,
	} {
		if got := WeakAdminPassword(pw); got != want {
			t.Errorf("WeakAdminPassword(%q) = %v, want %v", pw, got, want)
		}
	}
}
