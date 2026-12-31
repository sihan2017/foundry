package bootstrap

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	agentdomain "github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	authz "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	org "github.com/zhoujian/go-react-admin/server/internal/modules/org/application"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

func TestEnterpriseAIConfigAndMetaSeedSwitch(t *testing.T) {
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("Authorization") != "Bearer integration-secret-xyz" {
			w.WriteHeader(http.StatusUnauthorized)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":"tools-list-1","result":{"tools":[{"name":"lookup_order","description":"查订单","inputSchema":{"type":"object"}}]}}`))
	}))
	defer upstream.Close()

	ctx := context.Background()
	configPath := filepath.Join(t.TempDir(), "ai-config.yaml")
	if err := os.WriteFile(configPath, []byte(`mode: standalone
server:
  mode: release
web:
  embed: false
auth:
  issuer: http://localhost:18025
  op_crypto_secret: '0123456789-test-authorization-v4'
`), 0600); err != nil {
		t.Fatal(err)
	}

	t.Run("default seeds and AI config APIs", func(t *testing.T) {
		t.Setenv("FDE_DATABASE_DSN", isolatedAuthzSchema(t))
		t.Setenv("FDE_META_DISABLE_SAMPLE_SEED", "false")

		app, err := NewApp(ctx, configPath, false)
		if err != nil {
			t.Fatal(err)
		}
		defer app.Close(ctx)

		call := func(token, method, path string, body any, want int, out any) {
			t.Helper()
			encoded, err := json.Marshal(body)
			if err != nil {
				t.Fatal(err)
			}
			req := httptest.NewRequest(method, "/api/v1"+path, bytes.NewReader(encoded))
			req.Header.Set("Content-Type", "application/json")
			if token != "" {
				req.Header.Set("Authorization", "Bearer "+token)
			}
			res := httptest.NewRecorder()
			app.Engine.ServeHTTP(res, req)
			if res.Code != want {
				t.Fatalf("%s %s: HTTP %d want %d: %s", method, path, res.Code, want, res.Body)
			}
			if out != nil {
				if err := json.Unmarshal(res.Body.Bytes(), &struct {
					Data any `json:"data"`
				}{Data: out}); err != nil {
					t.Fatalf("decode %s: %v", path, err)
				}
			}
		}

		newUser := func(name, role string) string {
			t.Helper()
			const password = "AIConfig-test-password-42"
			user, err := app.Orgs.Users.CreateUser(ctx, org.CreateUserInput{TenantID: "default", Username: name, DisplayName: name, Password: password})
			if err != nil {
				t.Fatal(err)
			}
			p := principal.Principal{Kind: principal.KindUser, ID: user.ID, TenantID: "default"}
			if err := app.Authz.Service.EnsureSubjectHasRoleCode(ctx, "default", p.Kind, p.ID, role); err != nil {
				t.Fatal(err)
			}
			var loggedIn struct {
				Tokens struct {
					Access string `json:"access_token"`
				} `json:"tokens"`
			}
			call("", "POST", "/auth/login", map[string]string{"username": name, "password": password}, 200, &loggedIn)
			return loggedIn.Tokens.Access
		}
		adminToken := newUser("ai_admin", authz.RoleSuperAdmin)
		userToken := newUser("ai_plain_user", authz.RoleUser)

		// Ordinary user cannot list AI agents; route endpoint registration must match.
		call(userToken, "GET", "/ai/agents", nil, 403, nil)

		// Default demo agent seeded by migration.
		var agents []agentdomain.AIAgent
		call(adminToken, "GET", "/ai/agents", nil, 200, &agents)
		foundSeed := false
		for _, a := range agents {
			if a.Code == "foundry-assistant" {
				foundSeed = true
			}
		}
		if !foundSeed {
			t.Fatalf("expected seeded foundry-assistant agent, got %+v", agents)
		}

		// Meta 3 sample models still exist by default.
		var sampleCount int
		if err := app.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM meta_models WHERE tenant_id = 'default' AND name IN ('customer','project_delivery','it_asset')`).Scan(&sampleCount); err != nil {
			t.Fatal(err)
		}
		if sampleCount != 3 {
			t.Fatalf("expected 3 default meta sample models, got %d", sampleCount)
		}

		// Agent CRUD.
		ag := postAndDecode[agentdomain.AIAgent](t, call, adminToken, "/ai/agents", map[string]any{
			"code": "ops_agent", "name": "运维 Agent", "system_prompt": "帮助运维",
			"skill_codes": []string{}, "tool_names": []string{"lookup_order"},
		})
		if ag.ID == "" || !ag.Enabled {
			t.Fatalf("unexpected created agent: %+v", ag)
		}
		var ag2 agentdomain.AIAgent
		call(adminToken, "PUT", "/ai/agents/"+ag.ID, map[string]any{
			"name": "运维 Agent 2", "system_prompt": "更新提示词", "enabled": false,
		}, 200, &ag2)
		if ag2.Enabled || ag2.Name != "运维 Agent 2" {
			t.Fatalf("unexpected updated agent: %+v", ag2)
		}
		call(adminToken, "DELETE", "/ai/agents/"+ag.ID, nil, 204, nil)

		// Skill CRUD.
		sk := postAndDecode[agentdomain.AISkill](t, call, adminToken, "/ai/skills", map[string]any{
			"code": "order_lookup", "name": "查单技能", "content_md": "# 查单流程\n查询订单状态",
		})
		if sk.ID == "" || !sk.Enabled {
			t.Fatalf("unexpected skill: %+v", sk)
		}
		call(adminToken, "PUT", "/ai/skills/"+sk.ID, map[string]any{"name": "查单技能 v2", "content_md": "更新"}, 200, &sk)
		if sk.ContentMD != "更新" || sk.Name != "查单技能 v2" {
			t.Fatalf("skill update mismatch: %+v", sk)
		}
		call(adminToken, "DELETE", "/ai/skills/"+sk.ID, nil, 204, nil)

		// MCP server secret encryption at rest and sync.
		srv := postAndDecode[agentdomain.AIMCPServer](t, call, adminToken, "/ai/mcp/servers", map[string]any{
			"code": "erp", "name": "ERP MCP", "endpoint_url": upstream.URL, "auth_type": "bearer", "secret": "integration-secret-xyz",
		})
		if !srv.HasSecret || strings.Contains(srv.SecretMask, "integration-secret-xyz") {
			t.Fatalf("unexpected server secret metadata: %+v", srv)
		}
		var storedSecret string
		if err := app.DB.Pool.QueryRow(ctx, `SELECT secret_encrypted FROM ai_mcp_servers WHERE id = $1`, srv.ID).Scan(&storedSecret); err != nil {
			t.Fatal(err)
		}
		if storedSecret == "" || strings.Contains(storedSecret, "integration-secret-xyz") || !strings.HasPrefix(storedSecret, "v1:") {
			t.Fatalf("expected encrypted secret in DB, got %q", storedSecret)
		}

		syncRes := &struct {
			Synced int `json:"synced"`
		}{}
		call(adminToken, "POST", "/ai/mcp/servers/"+srv.ID+"/sync", nil, 200, syncRes)
		if syncRes.Synced != 1 {
			t.Fatalf("expected 1 synced tool, got %d", syncRes.Synced)
		}
		catalog := &agentdomain.MCPToolsCatalog{}
		call(adminToken, "GET", "/ai/mcp/tools", nil, 200, catalog)
		if len(catalog.MCPTools) != 1 || catalog.MCPTools[0].QualifiedName != "erp_lookup_order" || len(catalog.BuiltinTools) == 0 {
			t.Fatalf("unexpected tools catalog: %+v", catalog)
		}
		toolID := catalog.MCPTools[0].ID
		call(adminToken, "PUT", "/ai/mcp/tools/"+toolID, map[string]any{"risk_level": "confirm", "enabled": false}, 200, nil)
		call(adminToken, "DELETE", "/ai/mcp/servers/"+srv.ID, nil, 204, nil)
		catalog = &agentdomain.MCPToolsCatalog{}
		call(adminToken, "GET", "/ai/mcp/tools", nil, 200, catalog)
		if len(catalog.MCPTools) != 0 {
			t.Fatalf("expected cascade cleanup of tools, got %+v", catalog.MCPTools)
		}

		var auditCount int
		if err := app.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM sys_audit_logs WHERE action LIKE 'agent:mcp:%'`).Scan(&auditCount); err != nil {
			t.Fatal(err)
		}
		if auditCount < 4 {
			t.Fatalf("expected audit logs for MCP actions, got %d", auditCount)
		}
	})

	t.Run("disable_sample_seed switch skips meta samples", func(t *testing.T) {
		t.Setenv("FDE_DATABASE_DSN", isolatedAuthzSchema(t))
		t.Setenv("FDE_META_DISABLE_SAMPLE_SEED", "true")
		app, err := NewApp(ctx, configPath, false)
		if err != nil {
			t.Fatal(err)
		}
		defer app.Close(ctx)
		var sampleCount int
		if err := app.DB.Pool.QueryRow(ctx, `SELECT COUNT(*) FROM meta_models WHERE name IN ('customer','project_delivery','it_asset')`).Scan(&sampleCount); err != nil {
			t.Fatal(err)
		}
		if sampleCount != 0 {
			t.Fatalf("expected zero sample models when disable_sample_seed=true, got %d", sampleCount)
		}
	})
}

func postAndDecode[T any](t *testing.T, call func(string, string, string, any, int, any), token, path string, body any) T {
	t.Helper()
	var out T
	call(token, "POST", path, body, 201, &out)
	return out
}
