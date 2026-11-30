package services

import (
	"context"
	"errors"
	"os"
	"testing"
	"time"

	"investment-tracker/config"
	"investment-tracker/models"
	"investment-tracker/repository"

	"github.com/golang-jwt/jwt/v5"
	"go.mongodb.org/mongo-driver/bson"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
	"go.mongodb.org/mongo-driver/mongo/options"
)

func authTestDB(t *testing.T) (*mongo.Database, context.Context) {
	t.Helper()
	uri := os.Getenv("AUTH_TEST_MONGO_URI")
	if uri == "" {
		t.Skip("set AUTH_TEST_MONGO_URI to run the MongoDB integration test")
	}
	ctx, cancel := context.WithTimeout(context.Background(), 30*time.Second)
	t.Cleanup(cancel)
	client, err := mongo.Connect(ctx, options.Client().ApplyURI(uri).SetServerSelectionTimeout(5*time.Second))
	if err != nil {
		t.Fatal(err)
	}
	db := client.Database("finboard_auth_test_" + primitive.NewObjectID().Hex())
	t.Cleanup(func() {
		cleanup, stop := context.WithTimeout(context.Background(), 10*time.Second)
		defer stop()
		_ = db.Drop(cleanup)
		_ = client.Disconnect(cleanup)
	})
	return db, ctx
}

func tokenVersion(t *testing.T, secret, token string) int {
	t.Helper()
	claims := jwt.MapClaims{}
	if _, err := jwt.ParseWithClaims(token, claims, func(*jwt.Token) (interface{}, error) { return []byte(secret), nil }); err != nil {
		t.Fatal(err)
	}
	tv, _ := claims["tv"].(float64)
	return int(tv)
}

func TestAuthPasswordLifecycleIntegration(t *testing.T) {
	db, ctx := authTestDB(t)
	cfg := &config.Config{JWTSecret: "integration-secret-at-least-32-chars", AllowSignup: true}
	users := repository.NewUserRepo(db)
	svc := NewAuthService(users, cfg)

	signup, err := svc.Signup(ctx, models.SignupRequest{Name: "A", Email: "a@example.com", Password: "first-password"})
	if err != nil {
		t.Fatal(err)
	}
	if tv := tokenVersion(t, cfg.JWTSecret, signup.Token); tv != 0 {
		t.Fatalf("new account token version = %d, want 0", tv)
	}

	// Reset tokens are stored hashed and are single-use.
	raw, err := svc.issueResetToken(ctx, &signup.User)
	if err != nil {
		t.Fatal(err)
	}
	var stored bson.M
	if err := db.Collection("users").FindOne(ctx, bson.M{"_id": signup.User.ID}).Decode(&stored); err != nil {
		t.Fatal(err)
	}
	if stored["reset_token"] == raw || stored["reset_token"] != hashResetToken(raw) {
		t.Fatalf("stored reset token = %v, want SHA-256 of the issued token", stored["reset_token"])
	}
	if err := svc.ResetPassword(ctx, models.ResetPasswordRequest{Token: hashResetToken(raw), Password: "x-password"}); err == nil {
		t.Fatal("the stored hash must not work as a reset token")
	}
	if err := svc.ResetPassword(ctx, models.ResetPasswordRequest{Token: raw, Password: "second-password"}); err != nil {
		t.Fatal(err)
	}
	if err := svc.ResetPassword(ctx, models.ResetPasswordRequest{Token: raw, Password: "third-password"}); err == nil {
		t.Fatal("a reset token must not be reusable")
	}

	login, err := svc.Login(ctx, models.LoginRequest{Email: "a@example.com", Password: "second-password"})
	if err != nil {
		t.Fatal(err)
	}
	if tv := tokenVersion(t, cfg.JWTSecret, login.Token); tv != 1 {
		t.Fatalf("token version after reset = %d, want 1", tv)
	}

	changed, err := svc.ChangePassword(ctx, signup.User.ID.Hex(), models.ChangePasswordRequest{CurrentPassword: "second-password", NewPassword: "fourth-password"})
	if err != nil {
		t.Fatal(err)
	}
	if tv := tokenVersion(t, cfg.JWTSecret, changed.Token); tv != 2 {
		t.Fatalf("token version after change = %d, want 2", tv)
	}

	// A profile update made from a stale copy must not roll the version back.
	stale := signup.User
	stale.Name = "Renamed"
	if err := users.Update(ctx, &stale); err != nil {
		t.Fatal(err)
	}
	fresh, err := users.GetByID(ctx, signup.User.ID)
	if err != nil {
		t.Fatal(err)
	}
	if fresh.Name != "Renamed" || fresh.TokenVersion != 2 {
		t.Fatalf("after profile update: name=%q version=%d, want Renamed/2", fresh.Name, fresh.TokenVersion)
	}
}

func TestSignupAndAdminSeedingPolicyIntegration(t *testing.T) {
	db, ctx := authTestDB(t)
	users := repository.NewUserRepo(db)

	closed := NewAuthService(users, &config.Config{JWTSecret: "integration-secret-at-least-32-chars"})
	if _, err := closed.Signup(ctx, models.SignupRequest{Name: "B", Email: "b@example.com", Password: "password"}); !errors.Is(err, ErrSignupDisabled) {
		t.Fatalf("Signup with signups disabled: err = %v, want ErrSignupDisabled", err)
	}

	weak := NewAuthService(users, &config.Config{Production: true, AdminEmail: "admin@example.com", AdminPassword: config.DefaultAdminPassword})
	weak.SeedAdmin(ctx)
	if _, err := users.GetByEmail(ctx, "admin@example.com"); !errors.Is(err, mongo.ErrNoDocuments) {
		t.Fatalf("production admin seeded with the default password (err = %v)", err)
	}

	strong := NewAuthService(users, &config.Config{Production: true, AdminEmail: "admin@example.com", AdminPassword: "a-strong-admin-password"})
	strong.SeedAdmin(ctx)
	admin, err := users.GetByEmail(ctx, "admin@example.com")
	if err != nil || admin.Role != models.RoleAdmin {
		t.Fatalf("admin not seeded with a strong password: %v %+v", err, admin)
	}
}
