package web

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"testing/fstest"

	"github.com/gin-gonic/gin"
	"github.com/zhoujian/go-react-admin/server/internal/platform/config"
)

func TestRegisterStaticWithCustomFS(t *testing.T) {
	gin.SetMode(gin.TestMode)
	embedTrue := true
	cfg := &config.Config{
		Mode: "standalone",
		Web:  config.WebConfig{Embed: &embedTrue, Title: "Custom Host"},
		Auth: config.AuthConfig{Issuer: "http://localhost:8889"},
	}

	custom := fstest.MapFS{
		"dist/index.html":    {Data: []byte("<html>CUSTOM_DIST_INDEX</html>")},
		"dist/assets/app.js": {Data: []byte("window.__EXT__=1;")},
	}

	r := gin.New()
	RegisterStaticWithFS(r, cfg, custom)

	// 1. /config.js reflects host config
	rec := httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/config.js", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), `"title":"Custom Host"`) {
		t.Fatalf("unexpected /config.js: status=%d body=%s", rec.Code, rec.Body.String())
	}

	// 2. /admin/assets/app.js strips /admin/ prefix and serves from dist/
	rec = httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/admin/assets/app.js", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "window.__EXT__=1;") {
		t.Fatalf("unexpected static asset: status=%d body=%s", rec.Code, rec.Body.String())
	}

	// 3. SPA route falls back to custom index.html
	rec = httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/admin/factory/blueprints", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "CUSTOM_DIST_INDEX") {
		t.Fatalf("unexpected SPA fallback: status=%d body=%s", rec.Code, rec.Body.String())
	}

	// 4. Unknown /api/ route still returns structured JSON 404
	rec = httptest.NewRecorder()
	r.ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/api/v1/does-not-exist", nil))
	if rec.Code != http.StatusNotFound || !strings.Contains(rec.Body.String(), "NOT_FOUND") {
		t.Fatalf("expected API 404 JSON, got status=%d body=%s", rec.Code, rec.Body.String())
	}
}
