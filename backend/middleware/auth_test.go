package middleware

import (
	"context"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"investment-tracker/config"
	"investment-tracker/models"
	"investment-tracker/repository"

	"github.com/gin-gonic/gin"
	"github.com/golang-jwt/jwt/v5"
	"go.mongodb.org/mongo-driver/bson/primitive"
	"go.mongodb.org/mongo-driver/mongo"
)

const testSecret = "test-secret-that-is-at-least-32-chars"

type fakeUsers struct {
	users map[primitive.ObjectID]*models.User
	err   error
}

func (f fakeUsers) GetByID(_ context.Context, id primitive.ObjectID) (*models.User, error) {
	if f.err != nil {
		return nil, f.err
	}
	if u, ok := f.users[id]; ok {
		return u, nil
	}
	return nil, mongo.ErrNoDocuments
}

func init() { gin.SetMode(gin.TestMode) }

func signToken(t *testing.T, method jwt.SigningMethod, claims jwt.MapClaims) string {
	t.Helper()
	s, err := jwt.NewWithClaims(method, claims).SignedString([]byte(testSecret))
	if err != nil {
		t.Fatal(err)
	}
	return s
}

func claimsFor(u *models.User) jwt.MapClaims {
	return jwt.MapClaims{
		"user_id": u.ID.Hex(),
		"role":    string(u.Role),
		"tv":      u.TokenVersion,
		"exp":     time.Now().Add(time.Hour).Unix(),
	}
}

// newAuthRouter mounts the production middleware chain in front of a handler
// that echoes the effective user and owner scope.
func newAuthRouter(users UserLookup) *gin.Engine {
	r := gin.New()
	api := r.Group("/api", AuthRequired(&config.Config{JWTSecret: testSecret}, users), ViewOnlyCheck(), ScopeToEffectiveUser())
	echo := func(c *gin.Context) {
		owner, _ := repository.OwnerFrom(c.Request.Context())
		role, _ := c.Get("user_role")
		c.JSON(http.StatusOK, gin.H{"owner": owner, "role": role})
	}
	api.GET("/data", echo)
	api.POST("/data", echo)
	api.GET("/admin", AdminOnly(), echo)
	return r
}

func do(r http.Handler, method, path, token string, headers map[string]string) *httptest.ResponseRecorder {
	req := httptest.NewRequest(method, path, nil)
	if token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	w := httptest.NewRecorder()
	r.ServeHTTP(w, req)
	return w
}

func TestAuthRequired(t *testing.T) {
	user := &models.User{ID: primitive.NewObjectID(), Email: "u@example.com", Role: models.RoleUser, TokenVersion: 2}
	legacy := &models.User{ID: primitive.NewObjectID(), Email: "l@example.com", Role: models.RoleUser}
	users := fakeUsers{users: map[primitive.ObjectID]*models.User{user.ID: user, legacy.ID: legacy}}
	r := newAuthRouter(users)

	stale := claimsFor(user)
	stale["tv"] = 1
	noExp := claimsFor(user)
	delete(noExp, "exp")
	expired := claimsFor(user)
	expired["exp"] = time.Now().Add(-time.Minute).Unix()
	legacyClaims := claimsFor(legacy)
	delete(legacyClaims, "tv")
	unknown := claimsFor(&models.User{ID: primitive.NewObjectID()})

	cases := []struct {
		name   string
		header string
		want   int
	}{
		{"valid", "Bearer " + signToken(t, jwt.SigningMethodHS256, claimsFor(user)), http.StatusOK},
		{"token without version is accepted for version 0", "Bearer " + signToken(t, jwt.SigningMethodHS256, legacyClaims), http.StatusOK},
		{"missing header", "", http.StatusUnauthorized},
		{"not bearer", "Basic abc", http.StatusUnauthorized},
		{"revoked by password change", "Bearer " + signToken(t, jwt.SigningMethodHS256, stale), http.StatusUnauthorized},
		{"expired", "Bearer " + signToken(t, jwt.SigningMethodHS256, expired), http.StatusUnauthorized},
		{"no expiry", "Bearer " + signToken(t, jwt.SigningMethodHS256, noExp), http.StatusUnauthorized},
		{"other HMAC algorithm", "Bearer " + signToken(t, jwt.SigningMethodHS512, claimsFor(user)), http.StatusUnauthorized},
		{"deleted user", "Bearer " + signToken(t, jwt.SigningMethodHS256, unknown), http.StatusUnauthorized},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			req := httptest.NewRequest(http.MethodGet, "/api/data", nil)
			if tc.header != "" {
				req.Header.Set("Authorization", tc.header)
			}
			w := httptest.NewRecorder()
			r.ServeHTTP(w, req)
			if w.Code != tc.want {
				t.Fatalf("status = %d, want %d (%s)", w.Code, tc.want, w.Body)
			}
		})
	}

	t.Run("wrong secret", func(t *testing.T) {
		forged, _ := jwt.NewWithClaims(jwt.SigningMethodHS256, claimsFor(user)).SignedString([]byte("change-me-in-production-32chars!"))
		if w := do(r, http.MethodGet, "/api/data", forged, nil); w.Code != http.StatusUnauthorized {
			t.Fatalf("status = %d, want 401", w.Code)
		}
	})

	t.Run("database error is not reported as a bad token", func(t *testing.T) {
		broken := newAuthRouter(fakeUsers{err: errors.New("connection refused")})
		if w := do(broken, http.MethodGet, "/api/data", signToken(t, jwt.SigningMethodHS256, claimsFor(user)), nil); w.Code != http.StatusServiceUnavailable {
			t.Fatalf("status = %d, want 503", w.Code)
		}
	})
}

func TestRoleComesFromDatabaseNotToken(t *testing.T) {
	user := &models.User{ID: primitive.NewObjectID(), Role: models.RoleUser}
	r := newAuthRouter(fakeUsers{users: map[primitive.ObjectID]*models.User{user.ID: user}})
	claims := claimsFor(user)
	claims["role"] = "admin"
	token := signToken(t, jwt.SigningMethodHS256, claims)

	if w := do(r, http.MethodGet, "/api/admin", token, nil); w.Code != http.StatusForbidden {
		t.Errorf("admin route: status = %d, want 403", w.Code)
	}
	if w := do(r, http.MethodGet, "/api/data", token, map[string]string{"X-View-As-User": "someone-else"}); w.Code != http.StatusForbidden {
		t.Errorf("view-as: status = %d, want 403", w.Code)
	}
}

func TestViewAsScopesAdminToTargetReadOnly(t *testing.T) {
	admin := &models.User{ID: primitive.NewObjectID(), Role: models.RoleAdmin}
	r := newAuthRouter(fakeUsers{users: map[primitive.ObjectID]*models.User{admin.ID: admin}})
	token := signToken(t, jwt.SigningMethodHS256, claimsFor(admin))
	viewAs := map[string]string{"X-View-As-User": "target-user"}

	w := do(r, http.MethodGet, "/api/data", token, viewAs)
	if w.Code != http.StatusOK || !strings.Contains(w.Body.String(), `"owner":"target-user"`) {
		t.Fatalf("GET as target: %d %s", w.Code, w.Body)
	}
	if w := do(r, http.MethodPost, "/api/data", token, viewAs); w.Code != http.StatusForbidden {
		t.Errorf("POST as target: status = %d, want 403", w.Code)
	}
	w = do(r, http.MethodGet, "/api/data", token, nil)
	if !strings.Contains(w.Body.String(), `"owner":"`+admin.ID.Hex()+`"`) {
		t.Errorf("without view-as the admin should see own data: %s", w.Body)
	}
}
