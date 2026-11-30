package services

import (
	"context"
	"crypto/rand"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"fmt"
	"log"
	"sync"
	"time"

	"investment-tracker/config"
	"investment-tracker/models"
	"investment-tracker/repository"

	"github.com/golang-jwt/jwt/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"golang.org/x/crypto/bcrypt"
)

// ErrSignupDisabled is returned when ALLOW_SIGNUP is off.
var ErrSignupDisabled = errors.New("sign-up is disabled on this server")

// dummyHash is compared against when an email is unknown so that login takes
// as long as for a real account and doesn't reveal which emails exist.
var dummyHash = sync.OnceValue(func() []byte {
	h, _ := bcrypt.GenerateFromPassword([]byte("not-a-real-password"), bcrypt.DefaultCost)
	return h
})

func hashResetToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

type AuthService struct {
	userRepo  *repository.UserRepo
	jwtSecret []byte
	cfg       *config.Config
	mailer    *MessagingService
}

// SetMailer lets password-reset links be emailed when SMTP is configured.
func (s *AuthService) SetMailer(m *MessagingService) { s.mailer = m }

// Refresh issues a new token for an already-authenticated user.
func (s *AuthService) Refresh(ctx context.Context, userID string) (*models.AuthResponse, error) {
	oid, err := primitive.ObjectIDFromHex(userID)
	if err != nil {
		return nil, errors.New("invalid user")
	}
	user, err := s.userRepo.GetByID(ctx, oid)
	if err != nil {
		return nil, errors.New("user not found")
	}
	token, err := s.generateToken(user)
	if err != nil {
		return nil, err
	}
	return &models.AuthResponse{Token: token, User: *user}, nil
}

func NewAuthService(userRepo *repository.UserRepo, cfg *config.Config) *AuthService {
	return &AuthService{
		userRepo:  userRepo,
		jwtSecret: []byte(cfg.JWTSecret),
		cfg:       cfg,
	}
}

func (s *AuthService) SignupEnabled() bool { return s.cfg.AllowSignup }

func (s *AuthService) Signup(ctx context.Context, req models.SignupRequest) (*models.AuthResponse, error) {
	if !s.cfg.AllowSignup {
		return nil, ErrSignupDisabled
	}
	existing, _ := s.userRepo.GetByEmail(ctx, req.Email)
	if existing != nil {
		return nil, errors.New("email already registered")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	user := &models.User{
		Email:        req.Email,
		PasswordHash: string(hash),
		Name:         req.Name,
		Role:         models.RoleUser,
	}

	if err := s.userRepo.Create(ctx, user); err != nil {
		return nil, err
	}

	token, err := s.generateToken(user)
	if err != nil {
		return nil, err
	}

	return &models.AuthResponse{Token: token, User: *user}, nil
}

func (s *AuthService) Login(ctx context.Context, req models.LoginRequest) (*models.AuthResponse, error) {
	user, err := s.userRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		_ = bcrypt.CompareHashAndPassword(dummyHash(), []byte(req.Password))
		return nil, errors.New("invalid email or password")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.Password)); err != nil {
		return nil, errors.New("invalid email or password")
	}

	token, err := s.generateToken(user)
	if err != nil {
		return nil, err
	}

	return &models.AuthResponse{Token: token, User: *user}, nil
}

func (s *AuthService) ForgotPassword(ctx context.Context, req models.ForgotPasswordRequest) error {
	user, err := s.userRepo.GetByEmail(ctx, req.Email)
	if err != nil {
		// Don't reveal whether email exists
		return nil
	}

	resetToken, err := s.issueResetToken(ctx, user)
	if err != nil {
		return err
	}

	resetURL := fmt.Sprintf("%s/reset-password?token=%s", s.cfg.FrontendURL, resetToken)
	if s.mailer != nil && s.mailer.EmailAvailable() {
		body := fmt.Sprintf("Hi %s,\n\nUse this link within an hour to reset your Investment Tracker password:\n%s\n\nIf you didn't ask for this, you can ignore this email.", user.Name, resetURL)
		if err := s.mailer.SendEmail(user.Email, "Reset your password", body); err == nil {
			return nil
		} else {
			log.Printf("Password reset email failed for %s: %v", user.Email, err)
		}
	}
	// Reset links grant account access, so they are only logged in development.
	if s.cfg.Production {
		log.Printf("Password reset requested for %s, but email could not be sent; configure SMTP_* to deliver reset links", user.Email)
		return nil
	}
	log.Printf("=== PASSWORD RESET LINK ===\nUser: %s\nURL: %s\n===========================", user.Email, resetURL)

	return nil
}

// issueResetToken stores a hash of a new one-hour reset token and returns the
// token itself, which is only ever sent to the user.
func (s *AuthService) issueResetToken(ctx context.Context, user *models.User) (string, error) {
	tokenBytes := make([]byte, 32)
	if _, err := rand.Read(tokenBytes); err != nil {
		return "", err
	}
	token := hex.EncodeToString(tokenBytes)
	if err := s.userRepo.SetResetToken(ctx, user.ID, hashResetToken(token), time.Now().Add(time.Hour)); err != nil {
		return "", err
	}
	return token, nil
}

func (s *AuthService) ResetPassword(ctx context.Context, req models.ResetPasswordRequest) error {
	user, err := s.userRepo.GetByResetToken(ctx, hashResetToken(req.Token))
	if err != nil {
		return errors.New("invalid or expired reset token")
	}

	if user.ResetTokenExpiry == nil || time.Now().After(*user.ResetTokenExpiry) {
		return errors.New("invalid or expired reset token")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.Password), bcrypt.DefaultCost)
	if err != nil {
		return err
	}

	_, err = s.userRepo.UpdatePassword(ctx, user.ID, string(hash))
	return err
}

// ChangePassword signs out every other session and returns a fresh token for
// the caller.
func (s *AuthService) ChangePassword(ctx context.Context, userID string, req models.ChangePasswordRequest) (*models.AuthResponse, error) {
	id, err := primitive.ObjectIDFromHex(userID)
	if err != nil {
		return nil, errors.New("invalid user ID")
	}

	user, err := s.userRepo.GetByID(ctx, id)
	if err != nil {
		return nil, errors.New("user not found")
	}

	if err := bcrypt.CompareHashAndPassword([]byte(user.PasswordHash), []byte(req.CurrentPassword)); err != nil {
		return nil, errors.New("current password is incorrect")
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(req.NewPassword), bcrypt.DefaultCost)
	if err != nil {
		return nil, err
	}

	updated, err := s.userRepo.UpdatePassword(ctx, user.ID, string(hash))
	if err != nil {
		return nil, err
	}
	token, err := s.generateToken(updated)
	if err != nil {
		return nil, err
	}
	return &models.AuthResponse{Token: token, User: *updated}, nil
}

func (s *AuthService) GetProfile(ctx context.Context, userID string) (*models.User, error) {
	id, err := primitive.ObjectIDFromHex(userID)
	if err != nil {
		return nil, errors.New("invalid user ID")
	}
	return s.userRepo.GetByID(ctx, id)
}

func (s *AuthService) UpdateProfile(ctx context.Context, userID string, req models.UpdateProfileRequest2) (*models.User, error) {
	id, err := primitive.ObjectIDFromHex(userID)
	if err != nil {
		return nil, errors.New("invalid user ID")
	}

	user, err := s.userRepo.GetByID(ctx, id)
	if err != nil {
		return nil, errors.New("user not found")
	}

	if req.Name != "" {
		user.Name = req.Name
	}

	if err := s.userRepo.Update(ctx, user); err != nil {
		return nil, err
	}

	return user, nil
}

func (s *AuthService) GetAllUsers(ctx context.Context) ([]models.User, error) {
	return s.userRepo.GetAll(ctx)
}

func (s *AuthService) SeedAdmin(ctx context.Context) {
	existing, _ := s.userRepo.GetByEmail(ctx, s.cfg.AdminEmail)
	if existing != nil {
		if s.cfg.Production && bcrypt.CompareHashAndPassword([]byte(existing.PasswordHash), []byte(config.DefaultAdminPassword)) == nil {
			log.Printf("WARNING: admin account %s still uses the default password; change it now", existing.Email)
		}
		return
	}

	if s.cfg.Production && config.WeakAdminPassword(s.cfg.AdminPassword) {
		log.Printf("Not creating admin %s: set ADMIN_PASSWORD to a non-default value of at least 12 characters", s.cfg.AdminEmail)
		return
	}

	hash, err := bcrypt.GenerateFromPassword([]byte(s.cfg.AdminPassword), bcrypt.DefaultCost)
	if err != nil {
		log.Printf("Failed to hash admin password: %v", err)
		return
	}

	admin := &models.User{
		Email:        s.cfg.AdminEmail,
		PasswordHash: string(hash),
		Name:         "Admin",
		Role:         models.RoleAdmin,
	}

	if err := s.userRepo.Create(ctx, admin); err != nil {
		log.Printf("Failed to seed admin user: %v", err)
		return
	}

	log.Printf("Admin user seeded: %s", s.cfg.AdminEmail)
}

func (s *AuthService) generateToken(user *models.User) (string, error) {
	claims := jwt.MapClaims{
		"user_id": user.ID.Hex(),
		"email":   user.Email,
		"role":    string(user.Role),
		"tv":      user.TokenVersion,
		"exp":     time.Now().Add(7 * 24 * time.Hour).Unix(),
		"iat":     time.Now().Unix(),
	}

	token := jwt.NewWithClaims(jwt.SigningMethodHS256, claims)
	return token.SignedString(s.jwtSecret)
}
