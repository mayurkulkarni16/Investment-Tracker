package middleware

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"golang.org/x/time/rate"
)

func TestRateLimitPerClientIP(t *testing.T) {
	r := gin.New()
	if err := r.SetTrustedProxies([]string{"10.0.0.0/8"}); err != nil {
		t.Fatal(err)
	}
	r.POST("/login", RateLimit(rate.Limit(0.001), 2), func(c *gin.Context) { c.Status(http.StatusOK) })

	send := func(remote, xff string) *httptest.ResponseRecorder {
		req := httptest.NewRequest(http.MethodPost, "/login", nil)
		req.RemoteAddr = remote + ":1234"
		if xff != "" {
			req.Header.Set("X-Forwarded-For", xff)
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w
	}

	for i := 0; i < 2; i++ {
		if w := send("203.0.113.1", ""); w.Code != http.StatusOK {
			t.Fatalf("request %d: status = %d, want 200", i, w.Code)
		}
	}
	w := send("203.0.113.1", "")
	if w.Code != http.StatusTooManyRequests || w.Header().Get("Retry-After") == "" {
		t.Fatalf("over limit: status = %d Retry-After=%q, want 429 with Retry-After", w.Code, w.Header().Get("Retry-After"))
	}

	// A direct client can't dodge the limit by claiming another address.
	if w := send("203.0.113.1", "198.51.100.9"); w.Code != http.StatusTooManyRequests {
		t.Errorf("spoofed X-Forwarded-For from untrusted peer: status = %d, want 429", w.Code)
	}
	// Behind a trusted proxy, the right-most untrusted address is the client;
	// addresses the client prepends are ignored.
	for i := 0; i < 2; i++ {
		send("10.0.0.5", "198.51.100.7, 203.0.113.50")
	}
	if w := send("10.0.0.5", "192.0.2.99, 203.0.113.50"); w.Code != http.StatusTooManyRequests {
		t.Errorf("proxied client with forged prefix: status = %d, want 429", w.Code)
	}
	if w := send("10.0.0.5", "203.0.113.51"); w.Code != http.StatusOK {
		t.Errorf("different proxied client: status = %d, want 200", w.Code)
	}
}

func TestBodyLimit(t *testing.T) {
	r := gin.New()
	r.Use(BodyLimit(16, map[string]int64{"/upload/:id": 64}))
	read := func(c *gin.Context) {
		if _, err := io.ReadAll(c.Request.Body); err != nil {
			c.Status(http.StatusRequestEntityTooLarge)
			return
		}
		c.Status(http.StatusOK)
	}
	r.POST("/small", read)
	r.POST("/upload/:id", read)

	send := func(path string, size int, chunked bool) int {
		req := httptest.NewRequest(http.MethodPost, path, strings.NewReader(strings.Repeat("x", size)))
		if chunked {
			req.ContentLength = -1
		}
		w := httptest.NewRecorder()
		r.ServeHTTP(w, req)
		return w.Code
	}

	cases := []struct {
		name    string
		path    string
		size    int
		chunked bool
		want    int
	}{
		{"within default", "/small", 16, false, http.StatusOK},
		{"declared too large", "/small", 17, false, http.StatusRequestEntityTooLarge},
		{"streamed too large", "/small", 17, true, http.StatusRequestEntityTooLarge},
		{"route override allows more", "/upload/1", 64, false, http.StatusOK},
		{"route override still capped", "/upload/1", 65, true, http.StatusRequestEntityTooLarge},
	}
	for _, tc := range cases {
		if got := send(tc.path, tc.size, tc.chunked); got != tc.want {
			t.Errorf("%s: status = %d, want %d", tc.name, got, tc.want)
		}
	}
}
