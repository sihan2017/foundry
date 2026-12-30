package web

import (
	"embed"
	"encoding/json"
	"io/fs"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/zhoujian/go-react-admin/server/internal/platform/config"
)

//go:embed all:dist
var distFS embed.FS

// RegisterStatic mounts /config.js (always) and embedded SPA routes (when cfg.EmbedWeb() is true).
func RegisterStatic(r *gin.Engine, cfg *config.Config) {
	RegisterStaticWithFS(r, cfg, nil)
}

// RegisterStaticWithFS mounts /config.js and serves the embedded SPA from
// customFS when non-nil, falling back to Foundry's built-in embedded dist.
func RegisterStaticWithFS(r *gin.Engine, cfg *config.Config, customFS fs.FS) {
	r.GET("/config.js", func(c *gin.Context) {
		payload := map[string]any{
			"title":      cfg.Web.Title,
			"apiBaseUrl": cfg.Web.APIBaseURL,
			"oidcIssuer": cfg.Auth.Issuer,
			"oidcClient": "admin-web",
			"mode":       cfg.Mode,
		}
		b, _ := json.Marshal(payload)
		c.Header("Content-Type", "application/javascript; charset=utf-8")
		c.Header("Cache-Control", "no-store")
		c.String(http.StatusOK, "window.__APP_CONFIG__ = %s;\n", string(b))
	})

	if !cfg.EmbedWeb() {
		return
	}

	sub := resolveDistFS(customFS)
	if sub == nil {
		return
	}
	fileServer := http.FileServer(http.FS(sub))

	r.NoRoute(func(c *gin.Context) {
		p := c.Request.URL.Path
		if strings.HasPrefix(p, "/api/") ||
			strings.HasPrefix(p, "/oauth/") ||
			strings.HasPrefix(p, "/.well-known/") ||
			strings.HasPrefix(p, "/oidc/") {
			c.JSON(http.StatusNotFound, gin.H{"code": "NOT_FOUND", "message": "route not found"})
			return
		}

		trimmed := strings.TrimPrefix(p, "/")
		// The admin UI is built with base "/admin/", while the embedded dist
		// stores assets at the root. Try both the raw path and the path with
		// the "/admin/" prefix stripped so standalone serving matches the
		// gateway deployment where the prefix is removed upstream.
		candidates := []string{trimmed}
		if strings.HasPrefix(trimmed, "admin/") {
			candidates = append(candidates, strings.TrimPrefix(trimmed, "admin/"))
		}
		for _, candidate := range candidates {
			if candidate == "" {
				continue
			}
			f, err := sub.Open(candidate)
			if err != nil {
				continue
			}
			stat, sErr := f.Stat()
			_ = f.Close()
			if sErr != nil || stat.IsDir() {
				continue
			}
			originalPath := c.Request.URL.Path
			c.Request.URL.Path = "/" + candidate
			fileServer.ServeHTTP(c.Writer, c.Request)
			c.Request.URL.Path = originalPath
			return
		}

		// SPA fallback to index.html
		indexBytes, err := fs.ReadFile(sub, "index.html")
		if err != nil {
			c.String(http.StatusNotFound, "index.html not found")
			return
		}
		c.Data(http.StatusOK, "text/html; charset=utf-8", indexBytes)
	})
}

func resolveDistFS(customFS fs.FS) fs.FS {
	if customFS == nil {
		sub, err := fs.Sub(distFS, "dist")
		if err != nil {
			return nil
		}
		return sub
	}
	if _, err := fs.Stat(customFS, "index.html"); err == nil {
		return customFS
	}
	if sub, err := fs.Sub(customFS, "dist"); err == nil {
		if _, statErr := fs.Stat(sub, "index.html"); statErr == nil {
			return sub
		}
	}
	return customFS
}
