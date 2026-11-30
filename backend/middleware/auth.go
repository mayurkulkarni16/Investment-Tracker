package middleware

import (
	"context"
	"errors"
	"log"
	"net/http"
	"strings"

	"investment-tracker/config"
	"investment-tracker/models"
	"investment-tracker/repository"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

// UserLookup loads the account behind a token so revoked sessions and role
// changes take effect immediately.
type UserLookup interface {
	GetByID(ctx context.Context, id primitive.ObjectID) (*models.User, error)
}

func AuthRequired(cfg *config.Config, users UserLookup) gin.HandlerFunc {
	parser := jwt.NewParser(
		jwt.WithValidMethods([]string{jwt.SigningMethodHS256.Alg()}),
		jwt.WithExpirationRequired(),
	)
	return func(c *gin.Context) {
		authHeader := c.GetHeader("Authorization")
		if authHeader == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Authorization header required"})
			c.Abort()
			return
		}

		parts := strings.SplitN(authHeader, " ", 2)
		if len(parts) != 2 || parts[0] != "Bearer" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid authorization format"})
			c.Abort()
			return
		}

		claims := jwt.MapClaims{}
		token, err := parser.ParseWithClaims(parts[1], claims, func(*jwt.Token) (interface{}, error) {
			return []byte(cfg.JWTSecret), nil
		})
		if err != nil || !token.Valid {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			c.Abort()
			return
		}

		uid, _ := claims["user_id"].(string)
		oid, err := primitive.ObjectIDFromHex(uid)
		if err != nil {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token claims"})
			c.Abort()
			return
		}

		user, err := users.GetByID(c.Request.Context(), oid)
		if err != nil {
			if errors.Is(err, mongo.ErrNoDocuments) {
				c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid or expired token"})
			} else {
				log.Printf("auth: loading user %s: %v", uid, err)
				c.JSON(http.StatusServiceUnavailable, gin.H{"error": "Service temporarily unavailable"})
			}
			c.Abort()
			return
		}

		// Tokens issued before token versions existed carry no "tv" claim.
		tv, _ := claims["tv"].(float64)
		if int(tv) != user.TokenVersion {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Session expired, please log in again"})
			c.Abort()
			return
		}

		c.Set("user_id", uid)
		c.Set("user_email", user.Email)
		c.Set("user_role", string(user.Role))
		c.Next()
	}
}

func AdminOnly() gin.HandlerFunc {
	return func(c *gin.Context) {
		role, _ := c.Get("user_role")
		if role != "admin" {
			c.JSON(http.StatusForbidden, gin.H{"error": "Admin access required"})
			c.Abort()
			return
		}
		c.Next()
	}
}

func ViewOnlyCheck() gin.HandlerFunc {
	return func(c *gin.Context) {
		viewAsUser := c.GetHeader("X-View-As-User")
		if viewAsUser == "" {
			c.Next()
			return
		}

		// Only admins can impersonate
		role, _ := c.Get("user_role")
		if role != "admin" {
			c.JSON(http.StatusForbidden, gin.H{"error": "Only admins can view as other users"})
			c.Abort()
			return
		}

		// Block non-GET requests when impersonating
		if c.Request.Method != http.MethodGet {
			c.JSON(http.StatusForbidden, gin.H{"error": "View-only mode: modifications not allowed"})
			c.Abort()
			return
		}

		c.Set("view_user_id", viewAsUser)
		c.Next()
	}
}

// ScopeToEffectiveUser binds the effective user to the request context so that
// repositories only read or modify documents owned by that user. Must run after
// AuthRequired and ViewOnlyCheck.
func ScopeToEffectiveUser() gin.HandlerFunc {
	return func(c *gin.Context) {
		uid := GetEffectiveUserID(c)
		if uid == "" {
			c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid token claims"})
			c.Abort()
			return
		}
		c.Request = c.Request.WithContext(repository.WithOwner(c.Request.Context(), uid))
		c.Next()
	}
}

// GetEffectiveUserID returns the user ID to use for data queries.
// If admin is impersonating, returns the impersonated user's ID.
func GetEffectiveUserID(c *gin.Context) string {
	if viewUserID, exists := c.Get("view_user_id"); exists {
		return viewUserID.(string)
	}
	userID, _ := c.Get("user_id")
	uid, _ := userID.(string)
	return uid
}
