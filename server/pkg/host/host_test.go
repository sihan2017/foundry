package host_test

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"testing/fstest"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/zhoujian/go-react-admin/server/pkg/host"
)

func TestValidateExtensionsRejectsInvalidSpecs(t *testing.T) {
	validFS := fstest.MapFS{"00001_init.sql": {Data: []byte("-- +goose Up\nSELECT 1;\n")}}

	cases := []struct {
		name string
		exts []host.Extension
		want string
	}{
		{
			name: "missing name",
			exts: []host.Extension{{Name: "  "}},
			want: "extension name is required",
		},
		{
			name: "duplicate name",
			exts: []host.Extension{{Name: "sample"}, {Name: "sample"}},
			want: "duplicate extension name",
		},
		{
			name: "nil migration fs",
			exts: []host.Extension{{Name: "sample", Migrations: []host.MigrationSource{{TableName: "goose_sample_version"}}}},
			want: "non-nil filesystem",
		},
		{
			name: "reserved core goose version table",
			exts: []host.Extension{{Name: "sample", Migrations: []host.MigrationSource{{FS: validFS, TableName: "goose_db_version"}}}},
			want: "reserved for Foundry core",
		},
		{
			name: "invalid version table identifier",
			exts: []host.Extension{{Name: "sample", Migrations: []host.MigrationSource{{FS: validFS, TableName: "Bad-Table!"}}}},
			want: "invalid migration version table",
		},
		{
			name: "duplicate version table across extensions",
			exts: []host.Extension{
				{Name: "ext-a", Migrations: []host.MigrationSource{{FS: validFS, TableName: "goose_shared_version"}}},
				{Name: "ext-b", Migrations: []host.MigrationSource{{FS: validFS, TableName: "goose_shared_version"}}},
			},
			want: "duplicate migration version table",
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			err := host.ValidateExtensions(tc.exts)
			if err == nil {
				t.Fatalf("expected error containing %q, got nil", tc.want)
			}
			if !strings.Contains(err.Error(), tc.want) {
				t.Fatalf("expected error containing %q, got %q", tc.want, err.Error())
			}
		})
	}
}

func TestPrincipalContextRoundTrip(t *testing.T) {
	exp := time.Now().Add(time.Hour).UTC().Truncate(time.Second)
	want := host.Principal{
		Kind:        host.PrincipalAgent,
		ID:          "agent-1",
		TenantID:    "default",
		Username:    "bot-reviewer",
		DisplayName: "Reviewer",
		Roles:       []string{"admin"},
		Scopes:      []string{"sample:read"},
		Actor: &host.Principal{
			Kind:     host.PrincipalUser,
			ID:       "user-1",
			Username: "alice",
		},
		Constraints: host.PrincipalConstraints{
			ExpiresAt:        &exp,
			AllowedResources: []string{"sample:*"},
			Extra:            map[string]string{"env": "local"},
		},
	}

	ctx := host.WithPrincipal(context.Background(), want)
	got, ok := host.PrincipalFromContext(ctx)
	if !ok {
		t.Fatalf("expected principal in context")
	}
	if got.ID != want.ID || got.Kind != want.Kind || got.EffectiveTenant() != "default" {
		t.Fatalf("principal mismatch: got %+v want %+v", got, want)
	}
	if got.Actor == nil || got.Actor.ID != "user-1" {
		t.Fatalf("actor delegation lost: %+v", got.Actor)
	}
	if got.Constraints.Extra["env"] != "local" {
		t.Fatalf("constraints extra lost: %+v", got.Constraints.Extra)
	}
}

func TestHostExtensionLifecycleIntegration(t *testing.T) {
	dsn := strings.TrimSpace(os.Getenv("GRA_AUTHZ_TEST_DSN"))
	if dsn == "" {
		t.Skip("GRA_AUTHZ_TEST_DSN not set")
	}

	parsed, err := url.Parse(dsn)
	if err != nil || (parsed.Scheme != "postgres" && parsed.Scheme != "postgresql") {
		t.Fatalf("GRA_AUTHZ_TEST_DSN must be a PostgreSQL URL")
	}

	ctx := context.Background()
	adminPool, err := pgxpool.New(ctx, dsn)
	if err != nil {
		t.Fatalf("connect test db: %v", err)
	}
	defer adminPool.Close()

	schema := fmt.Sprintf("host_ext_test_%d", time.Now().UnixNano())
	quotedSchema := pgx.Identifier{schema}.Sanitize()
	if _, err := adminPool.Exec(ctx, "CREATE SCHEMA "+quotedSchema); err != nil {
		t.Fatalf("create test schema: %v", err)
	}
	defer func() {
		_, _ = adminPool.Exec(context.Background(), "DROP SCHEMA IF EXISTS "+quotedSchema+" CASCADE")
	}()

	params := parsed.Query()
	params.Set("search_path", schema)
	parsed.RawQuery = params.Encode()
	schemaDSN := parsed.String()
	// Prevent any outer FDE_* env vars from overriding the isolated test schema.
	t.Setenv("FDE_DATABASE_DSN", schemaDSN)
	t.Setenv("FDE_MODE", "standalone")

	cfgPath := filepath.Join(t.TempDir(), "config.yaml")
	cfgYAML := fmt.Sprintf(`mode: standalone
server:
  addr: ":0"
  mode: "test"
  cors_origins: ["http://localhost:5173"]
database:
  dsn: %q
  max_open_conns: 5
  max_idle_conns: 2
web:
  embed: true
  title: "Host Extension Test"
auth:
  issuer: "http://localhost:8889"
  access_token_ttl: 15m
  refresh_token_ttl: 24h
  op_crypto_secret: "host-test-32-byte-crypto-secret!"
  dev_mock_upstream: false
`, schemaDSN)
	if err := os.WriteFile(cfgPath, []byte(cfgYAML), 0o600); err != nil {
		t.Fatalf("write config: %v", err)
	}

	extMigrations := fstest.MapFS{
		"00001_ext_items.sql": {
			Data: []byte(`-- +goose Up
CREATE TABLE ext_sample_items (
    id TEXT PRIMARY KEY,
    tenant_id VARCHAR(64) NOT NULL DEFAULT 'default',
    label TEXT NOT NULL
);
-- +goose Down
DROP TABLE IF EXISTS ext_sample_items;
`),
		},
	}

	customWebFS := fstest.MapFS{
		"index.html": {Data: []byte("<!doctype html><html><body>CUSTOM_HOST_SPA</body></html>")},
		"assets/app.js": {
			Data: []byte("console.log('custom-host-asset');"),
		},
	}

	var closeOrder []string
	var extRuntime host.Runtime

	ext := host.Extension{
		Name: "sample-ext",
		Migrations: []host.MigrationSource{{
			FS:        extMigrations,
			TableName: "goose_sample_ext_version",
		}},
		RegisterPermissions: func(reg host.PermissionRegistry) {
			reg.RegisterResourceType(host.ResourceTypeDef{
				Name:        "ext.item",
				DisplayName: "示例扩展项",
			})
			reg.RegisterPermission(
				host.PermissionDef{
					Code:         "menu:ext_items",
					Name:         "扩展项",
					Type:         host.PermMenu,
					ResourceType: "ext.item",
					ParentCode:   "menu:workspace",
					MenuPath:     "/ext/items",
					SortOrder:    50,
					TitleKey:     "ext.items",
					PageRequires: "api:ext.item.list",
				},
				host.PermissionDef{
					Code:         "ext:item:read",
					Name:         "查看扩展项",
					Type:         host.PermAction,
					ResourceType: "ext.item",
					ParentCode:   "menu:ext_items",
					SortOrder:    501,
				},
			)
			reg.RegisterPageResources("menu:ext_items", []host.PageEndpoint{
				{
					Key:          "ext.item.list",
					Method:       "GET",
					Path:         "/ext/items",
					Action:       "ext:item:read",
					ResourceType: "ext.item",
					Name:         "扩展项列表",
				},
			})
		},
		Init: func(initCtx context.Context, rt host.Runtime) error {
			extRuntime = rt
			rt.Scheduler().RegisterTask("ext.sample.ping", func(ctx context.Context, payload json.RawMessage) error {
				return nil
			})
			return rt.WithinTx(initCtx, func(txCtx context.Context) error {
				if err := rt.DBFromContext(txCtx).Exec(
					`INSERT INTO ext_sample_items (id, tenant_id, label) VALUES (?, 'default', ?)`,
					"item-1", "hello-extension",
				).Error; err != nil {
					return err
				}
				return rt.RecordAudit(txCtx, host.AuditEntry{
					TenantID:      "default",
					PrincipalKind: host.PrincipalService,
					PrincipalID:   "ext-init",
					Action:        "ext:item:seed",
					ResourceType:  "ext.item",
					ResourceID:    "item-1",
					Detail:        map[string]any{"source": "host_test"},
				})
			})
		},
		RegisterRoutes: func(routes host.RouteRegistrar) {
			routes.API().GET("/ext/items", routes.AuthMiddleware(), routes.RequirePerm("ext:item:read", "ext.item"), func(c *gin.Context) {
				routes.OK(c, gin.H{"ok": true})
			})
		},
		RegisterAgentTools: func(reg host.ToolRegistrar) {
			reg.RegisterPack(host.ToolPackMeta{
				ID:          "sample_ext",
				Title:       "示例扩展",
				Description: "主机扩展自定义工具包",
			})
			reg.RegisterTool(host.ToolDef{
				Name:         "list_sample_ext_items",
				Title:        "查询示例扩展项",
				Description:  "返回示例扩展记录",
				Category:     "sample_ext",
				RiskLevel:    host.ToolRiskRead,
				RequiredPerm: "ext:item:read",
				ResourceType: "ext.item",
				Execute: func(ctx context.Context, p host.Principal, args map[string]any) (string, error) {
					return `{"items":["item-1"]}`, nil
				},
			})
		},
		Close: func(ctx context.Context) error {
			closeOrder = append(closeOrder, "sample-ext")
			return nil
		},
	}

	secondExt := host.Extension{
		Name: "second-ext",
		Close: func(ctx context.Context) error {
			closeOrder = append(closeOrder, "second-ext")
			return nil
		},
	}

	h, err := host.New(ctx, cfgPath,
		host.WithStartScheduler(false),
		host.WithWebFS(customWebFS),
		host.WithExtension(ext),
		host.WithExtension(secondExt),
	)
	if err != nil {
		t.Fatalf("host.New failed: %v", err)
	}

	// Verify extension table and audit row were committed in the same transaction.
	var label string
	if err := extRuntime.Pool().QueryRow(ctx, `SELECT label FROM ext_sample_items WHERE id = 'item-1'`).Scan(&label); err != nil {
		t.Fatalf("query extension table failed: %v", err)
	}
	if label != "hello-extension" {
		t.Fatalf("unexpected extension row label %q", label)
	}
	var auditCount int
	if err := extRuntime.Pool().QueryRow(ctx, `SELECT COUNT(*) FROM sys_audit_logs WHERE action = 'ext:item:seed' AND resource_id = 'item-1'`).Scan(&auditCount); err != nil {
		t.Fatalf("query audit row failed: %v", err)
	}
	if auditCount != 1 {
		t.Fatalf("expected 1 audit row, got %d", auditCount)
	}

	// Verify custom WebFS serves SPA fallback and assets, while keeping /api 404 JSON.
	rec := httptest.NewRecorder()
	h.Engine().ServeHTTP(rec, httptest.NewRequest(http.MethodGet, "/admin/ext/items", nil))
	if rec.Code != http.StatusOK || !strings.Contains(rec.Body.String(), "CUSTOM_HOST_SPA") {
		t.Fatalf("expected custom SPA index, got status=%d body=%q", rec.Code, rec.Body.String())
	}

	assetRec := httptest.NewRecorder()
	h.Engine().ServeHTTP(assetRec, httptest.NewRequest(http.MethodGet, "/admin/assets/app.js", nil))
	if assetRec.Code != http.StatusOK || !strings.Contains(assetRec.Body.String(), "custom-host-asset") {
		t.Fatalf("expected custom SPA asset, got status=%d body=%q", assetRec.Code, assetRec.Body.String())
	}

	// Verify protected extension API rejects unauthenticated access cleanly.
	apiRec := httptest.NewRecorder()
	h.Engine().ServeHTTP(apiRec, httptest.NewRequest(http.MethodGet, "/api/v1/ext/items", nil))
	if apiRec.Code != http.StatusUnauthorized {
		t.Fatalf("expected 401 on protected extension route, got %d", apiRec.Code)
	}

	h.Close(ctx)
	if strings.Join(closeOrder, ",") != "second-ext,sample-ext" {
		t.Fatalf("expected LIFO extension close order, got %v", closeOrder)
	}
}
