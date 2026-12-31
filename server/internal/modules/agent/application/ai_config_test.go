package application

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

type fakeAIConfigRepo struct {
	agents  map[string]domain.AIAgent
	skills  map[string]domain.AISkill
	servers map[string]domain.AIMCPServer
	secrets map[string]string
	tools   map[string]domain.AIMCPTool
}

func newFakeAIConfigRepo() *fakeAIConfigRepo {
	return &fakeAIConfigRepo{
		agents: map[string]domain.AIAgent{}, skills: map[string]domain.AISkill{},
		servers: map[string]domain.AIMCPServer{}, secrets: map[string]string{}, tools: map[string]domain.AIMCPTool{},
	}
}

func (r *fakeAIConfigRepo) ListAIAgents(_ context.Context, tid string) ([]domain.AIAgent, error) {
	out := []domain.AIAgent{}
	for _, a := range r.agents {
		if a.TenantID == tid {
			out = append(out, a)
		}
	}
	return out, nil
}
func (r *fakeAIConfigRepo) GetAIAgent(_ context.Context, tid, id string) (*domain.AIAgent, error) {
	a, ok := r.agents[tid+":"+id]
	if !ok {
		return nil, nil
	}
	c := a
	return &c, nil
}
func (r *fakeAIConfigRepo) GetAIAgentByCode(_ context.Context, tid, code string) (*domain.AIAgent, error) {
	for _, a := range r.agents {
		if a.TenantID == tid && a.Code == code {
			c := a
			return &c, nil
		}
	}
	return nil, nil
}
func (r *fakeAIConfigRepo) CreateAIAgent(_ context.Context, a *domain.AIAgent) error {
	r.agents[a.TenantID+":"+a.ID] = *a
	return nil
}
func (r *fakeAIConfigRepo) UpdateAIAgent(_ context.Context, a *domain.AIAgent) error {
	r.agents[a.TenantID+":"+a.ID] = *a
	return nil
}
func (r *fakeAIConfigRepo) DeleteAIAgent(_ context.Context, tid, id string) error {
	delete(r.agents, tid+":"+id)
	return nil
}

func (r *fakeAIConfigRepo) ListAISkills(_ context.Context, tid string) ([]domain.AISkill, error) {
	out := []domain.AISkill{}
	for _, s := range r.skills {
		if s.TenantID == tid {
			out = append(out, s)
		}
	}
	return out, nil
}
func (r *fakeAIConfigRepo) GetAISkill(_ context.Context, tid, id string) (*domain.AISkill, error) {
	s, ok := r.skills[tid+":"+id]
	if !ok {
		return nil, nil
	}
	c := s
	return &c, nil
}
func (r *fakeAIConfigRepo) GetAISkillByCode(_ context.Context, tid, code string) (*domain.AISkill, error) {
	for _, s := range r.skills {
		if s.TenantID == tid && s.Code == code {
			c := s
			return &c, nil
		}
	}
	return nil, nil
}
func (r *fakeAIConfigRepo) CreateAISkill(_ context.Context, s *domain.AISkill) error {
	r.skills[s.TenantID+":"+s.ID] = *s
	return nil
}
func (r *fakeAIConfigRepo) UpdateAISkill(_ context.Context, s *domain.AISkill) error {
	r.skills[s.TenantID+":"+s.ID] = *s
	return nil
}
func (r *fakeAIConfigRepo) DeleteAISkill(_ context.Context, tid, id string) error {
	delete(r.skills, tid+":"+id)
	return nil
}

func (r *fakeAIConfigRepo) ListMCPServers(_ context.Context, tid string) ([]domain.AIMCPServer, error) {
	out := []domain.AIMCPServer{}
	for _, s := range r.servers {
		if s.TenantID == tid {
			s.SecretEncrypted = ""
			out = append(out, s)
		}
	}
	return out, nil
}
func (r *fakeAIConfigRepo) GetMCPServer(_ context.Context, tid, id string) (*domain.AIMCPServer, error) {
	s, ok := r.servers[tid+":"+id]
	if !ok {
		return nil, nil
	}
	s.SecretEncrypted = ""
	return &s, nil
}
func (r *fakeAIConfigRepo) GetMCPServerByCode(_ context.Context, tid, code string) (*domain.AIMCPServer, error) {
	for _, s := range r.servers {
		if s.TenantID == tid && s.Code == code {
			s.SecretEncrypted = ""
			return &s, nil
		}
	}
	return nil, nil
}
func (r *fakeAIConfigRepo) GetMCPServerSecret(_ context.Context, tid, id string) (string, error) {
	return r.secrets[tid+":"+id], nil
}
func (r *fakeAIConfigRepo) CreateMCPServer(_ context.Context, s *domain.AIMCPServer, secret string) error {
	s.SecretEncrypted = "enc:" + secret
	s.HasSecret = secret != ""
	r.servers[s.TenantID+":"+s.ID] = *s
	r.secrets[s.TenantID+":"+s.ID] = secret
	return nil
}
func (r *fakeAIConfigRepo) UpdateMCPServer(_ context.Context, s *domain.AIMCPServer, secret *string) error {
	key := s.TenantID + ":" + s.ID
	old := r.servers[key]
	s.SecretEncrypted = old.SecretEncrypted
	s.HasSecret = old.HasSecret
	if secret != nil {
		s.SecretEncrypted = "enc:" + *secret
		s.HasSecret = *secret != ""
		r.secrets[key] = *secret
	}
	r.servers[key] = *s
	return nil
}
func (r *fakeAIConfigRepo) UpdateMCPServerSyncStatus(_ context.Context, tid, id, status, errMsg string, at time.Time) error {
	key := tid + ":" + id
	s := r.servers[key]
	s.LastSyncStatus = status
	s.LastSyncError = errMsg
	s.LastSyncAt = &at
	r.servers[key] = s
	return nil
}
func (r *fakeAIConfigRepo) DeleteMCPServer(_ context.Context, tid, id string) error {
	delete(r.servers, tid+":"+id)
	for k, t := range r.tools {
		if t.TenantID == tid && t.ServerID == id {
			delete(r.tools, k)
		}
	}
	return nil
}

func (r *fakeAIConfigRepo) ListMCPTools(_ context.Context, tid string) ([]domain.AIMCPTool, error) {
	out := []domain.AIMCPTool{}
	for _, t := range r.tools {
		if t.TenantID == tid {
			out = append(out, t)
		}
	}
	return out, nil
}
func (r *fakeAIConfigRepo) GetMCPTool(_ context.Context, tid, id string) (*domain.AIMCPTool, error) {
	t, ok := r.tools[tid+":"+id]
	if !ok {
		return nil, nil
	}
	c := t
	return &c, nil
}
func (r *fakeAIConfigRepo) CreateMCPTool(_ context.Context, t *domain.AIMCPTool) error {
	for _, cur := range r.tools {
		if cur.TenantID == t.TenantID && cur.QualifiedName == t.QualifiedName {
			return errDuplicate
		}
	}
	r.tools[t.TenantID+":"+t.ID] = *t
	return nil
}
func (r *fakeAIConfigRepo) UpdateMCPTool(_ context.Context, t *domain.AIMCPTool) error {
	r.tools[t.TenantID+":"+t.ID] = *t
	return nil
}
func (r *fakeAIConfigRepo) DeleteMCPTool(_ context.Context, tid, id string) error {
	delete(r.tools, tid+":"+id)
	return nil
}
func (r *fakeAIConfigRepo) UpsertSyncedMCPTools(_ context.Context, tid, serverID, serverCode string, tools []domain.AIMCPTool) error {
	for _, t := range tools {
		updated := false
		for k, cur := range r.tools {
			if cur.TenantID == tid && cur.QualifiedName == serverCode+"_"+t.ToolName {
				cur.ToolName = t.ToolName
				cur.Description = t.Description
				cur.InputSchemaJSON = t.InputSchemaJSON
				r.tools[k] = cur
				updated = true
				break
			}
		}
		if !updated {
			t.TenantID = tid
			t.QualifiedName = serverCode + "_" + t.ToolName
			t.RiskLevel = domain.MCPRiskRead
			t.Enabled = true
			r.tools[tid+":"+t.ID] = t
		}
	}
	return nil
}

var errDuplicate = errors.New("duplicate qualified_name")

type memAuditor struct {
	entries []string
	details []map[string]any
}

func (a *memAuditor) record(_ context.Context, _ principal.Principal, action, _ string, _ string, detail map[string]any) {
	a.entries = append(a.entries, action)
	a.details = append(a.details, detail)
}

func setupAIConfigTestSvc(t *testing.T, audit *memAuditor) (*AIConfigService, *fakeAIConfigRepo) {
	t.Helper()
	repo := newFakeAIConfigRepo()
	base := NewService(domain.NewToolRegistry(), nil, nil, nil, 4)
	if audit != nil {
		base.SetAuditRecorder(audit.record)
	}
	base.registry.Register(domain.ToolDef{
		Name: "query_users", Title: "查询用户", Category: "org", RiskLevel: domain.RiskRead,
		Execute: func(context.Context, principal.Principal, map[string]any) (string, error) { return "", nil },
	})
	svc := NewAIConfigService(base, repo)
	return svc, repo
}

func TestAIConfigAgentAndSkillCRUD(t *testing.T) {
	auditor := &memAuditor{}
	svc, _ := setupAIConfigTestSvc(t, auditor)
	ctx := context.Background()
	p := principal.Principal{Kind: principal.KindUser, ID: "u1", TenantID: "default"}

	if _, err := svc.CreateAIAgent(ctx, p, SaveAIAgentInput{Code: "Bad Code", Name: "X"}); err == nil {
		t.Fatal("expected invalid code error")
	}
	ag, err := svc.CreateAIAgent(ctx, p, SaveAIAgentInput{
		Code: "ops_helper", Name: "运维助手", SystemPrompt: "你是运维助手",
		SkillCodes: []string{"incident", "incident", " "}, ToolNames: []string{"query_users"},
	})
	if err != nil {
		t.Fatalf("create agent: %v", err)
	}
	if !ag.Enabled || len(ag.SkillCodes) != 1 {
		t.Fatalf("expected enabled=true and deduped skills: %+v", ag)
	}
	updated, err := svc.UpdateAIAgent(ctx, p, ag.ID, SaveAIAgentInput{
		Name: "运维助手 Pro", SystemPrompt: "new", SkillCodes: []string{"incident"}, Enabled: ptrBool(false),
	})
	if err != nil || updated.Enabled || updated.Name != "运维助手 Pro" {
		t.Fatalf("update agent failed: %+v %v", updated, err)
	}

	sk, err := svc.CreateAISkill(ctx, p, SaveAISkillInput{Code: "incident", Name: "故障应急", ContentMD: "# 步骤\n1. 确认影响面"})
	if err != nil || sk.ContentMD == "" || !sk.Enabled {
		t.Fatalf("create skill failed: %+v %v", sk, err)
	}
	if _, err := svc.CreateAISkill(ctx, p, SaveAISkillInput{Code: "incident", Name: "重复"}); err == nil {
		t.Fatal("expected duplicate skill code conflict")
	}
	if err := svc.DeleteAISkill(ctx, p, sk.ID); err != nil {
		t.Fatalf("delete skill: %v", err)
	}
	if err := svc.DeleteAIAgent(ctx, p, ag.ID); err != nil {
		t.Fatalf("delete agent: %v", err)
	}
	if len(auditor.entries) != 5 {
		t.Fatalf("expected 5 audit entries, got %v", auditor.entries)
	}
}

func ptrBool(v bool) *bool { return &v }

func TestAIConfigMCPServersToolsAndSync(t *testing.T) {
	const secretToken = "tok_super_secret_123456"
	var gotAuth string
	serversSeen := 0
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-Test-Require-Session") != "" {
			t.Error("unexpected test header")
		}
		gotAuth = r.Header.Get("Authorization")
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		switch body["method"] {
		case "initialize":
			w.Header().Set("Mcp-Session-Id", "sess-123")
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":"initialize-1","result":{"protocolVersion":"2025-03-26","capabilities":{"tools":{}}}}`))
		case "notifications/initialized":
			w.WriteHeader(http.StatusAccepted)
		case "tools/list":
			// Require session id after initialize when session mode is toggled.
			if r.Header.Get("X-Require-Session") == "1" && r.Header.Get("Mcp-Session-Id") != "sess-123" {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = w.Write([]byte(`{"error":"missing session"}`))
				return
			}
			serversSeen++
			w.Header().Set("Content-Type", "text/event-stream")
			_, _ = w.Write([]byte("event: message\ndata: {\"jsonrpc\":\"2.0\",\"id\":\"tools-list-1\",\"result\":{\"tools\":[{\"name\":\"search_docs\",\"description\":\"搜索文档\",\"inputSchema\":{\"type\":\"object\"}},{\"name\":\"create_doc\",\"description\":\"创建文档\"}]}}\n\n"))
		default:
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer upstream.Close()

	auditor := &memAuditor{}
	svc, _ := setupAIConfigTestSvc(t, auditor)
	ctx := context.Background()
	p := principal.Principal{Kind: principal.KindUser, ID: "u1", TenantID: "default"}

	srv, err := svc.CreateMCPServer(ctx, p, SaveMCPServerInput{
		Code: "docs", Name: "文档 MCP", EndpointURL: upstream.URL, AuthType: "bearer", Secret: secretToken,
	})
	if err != nil {
		t.Fatalf("create mcp server: %v", err)
	}
	encoded, _ := json.Marshal(srv)
	if strings.Contains(string(encoded), secretToken) || strings.Contains(string(encoded), "secret_encrypted") {
		t.Fatalf("secret leaked in JSON: %s", string(encoded))
	}
	if !srv.HasSecret || srv.AuthHeader != "Authorization" {
		t.Fatalf("unexpected secret metadata: %+v", srv)
	}

	res, err := svc.SyncMCPServer(ctx, p, srv.ID)
	if err != nil {
		t.Fatalf("sync mcp tools: %v", err)
	}
	if gotAuth != "Bearer "+secretToken {
		t.Fatalf("expected bearer header, got %q", gotAuth)
	}
	if res.Synced != 2 || res.Server.LastSyncStatus != "ok" || res.Server.LastSyncAt == nil {
		t.Fatalf("unexpected sync result: %+v", res)
	}

	// Customize risk level & enabled state of a synced tool, then verify re-sync preserves them.
	catalog, err := svc.ListMCPToolsCatalog(ctx, p)
	if err != nil || len(catalog.MCPTools) != 2 || len(catalog.BuiltinTools) != 1 {
		t.Fatalf("unexpected catalog: %+v err=%v", catalog, err)
	}
	var docToolID string
	for _, tl := range catalog.MCPTools {
		if tl.ToolName == "create_doc" {
			docToolID = tl.ID
			if tl.QualifiedName != "docs_create_doc" || tl.ServerCode != "docs" {
				t.Fatalf("unexpected qualified name: %+v", tl)
			}
		}
	}
	tl, err := svc.UpdateMCPTool(ctx, p, docToolID, UpdateMCPToolInput{RiskLevel: ptrStr("confirm"), Enabled: ptrBool(false)})
	if err != nil || tl.RiskLevel != "confirm" || tl.Enabled {
		t.Fatalf("update tool failed: %+v %v", tl, err)
	}
	if _, err := svc.SyncMCPServer(ctx, p, srv.ID); err != nil {
		t.Fatalf("second sync: %v", err)
	}
	tl, _ = svc.aiRepo.GetMCPTool(ctx, "default", docToolID)
	if tl.RiskLevel != "confirm" || tl.Enabled {
		t.Fatalf("re-sync must preserve custom risk/enabled settings: %+v", tl)
	}

	// Manual tool registration and deletion.
	manual, err := svc.CreateMCPTool(ctx, p, CreateMCPToolInput{ServerID: srv.ID, ToolName: "manual_ping", RiskLevel: "confirm"})
	if err != nil || manual.QualifiedName != "docs_manual_ping" || manual.RiskLevel != "confirm" {
		t.Fatalf("manual tool failed: %+v %v", manual, err)
	}
	if err := svc.DeleteMCPTool(ctx, p, manual.ID); err != nil {
		t.Fatalf("delete manual tool: %v", err)
	}

	// Failing upstream updates last_sync_status and returns clear error without leaking token.
	failUpstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.WriteHeader(http.StatusInternalServerError)
		_, _ = w.Write([]byte("upstream exploded"))
	}))
	defer failUpstream.Close()
	badSrv, err := svc.CreateMCPServer(ctx, p, SaveMCPServerInput{
		Code: "broken", Name: "故障上游", EndpointURL: failUpstream.URL, AuthType: "api_key", Secret: secretToken,
	})
	if err != nil {
		t.Fatal(err)
	}
	_, err = svc.SyncMCPServer(ctx, p, badSrv.ID)
	if err == nil || strings.Contains(err.Error(), secretToken) {
		t.Fatalf("expected safe sync error, got %v", err)
	}
	gotBad, _ := svc.aiRepo.GetMCPServer(ctx, "default", badSrv.ID)
	if gotBad.LastSyncStatus != "error" || gotBad.LastSyncError == "" {
		t.Fatalf("expected error status persisted, got %+v", gotBad)
	}

	// Audit entries must never contain the secret.
	for _, d := range auditor.details {
		b, _ := json.Marshal(d)
		if strings.Contains(string(b), secretToken) {
			t.Fatal("audit detail leaked secret")
		}
	}

	// Deleting server cascades tools.
	if err := svc.DeleteMCPServer(ctx, p, srv.ID); err != nil {
		t.Fatal(err)
	}
	catalog, _ = svc.ListMCPToolsCatalog(ctx, p)
	if len(catalog.MCPTools) != 0 {
		t.Fatalf("expected cascade tool cleanup, got %+v", catalog.MCPTools)
	}
}

func ptrStr(s string) *string { return &s }

func TestMCPSyncInitializeFallback(t *testing.T) {
	sawInitialize := false
	upstream := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		var body map[string]any
		_ = json.NewDecoder(r.Body).Decode(&body)
		switch body["method"] {
		case "initialize":
			sawInitialize = true
			if r.Header.Get("X-API-Key") != "k123456789" {
				t.Errorf("missing api key header: %v", r.Header)
			}
			w.Header().Set("Mcp-Session-Id", "s-42")
			_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":"initialize-1","result":{"protocolVersion":"2025-03-26"}}`))
		case "notifications/initialized":
			if r.Header.Get("Mcp-Session-Id") != "s-42" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			w.WriteHeader(http.StatusAccepted)
		case "tools/list":
			if r.Header.Get("Mcp-Session-Id") != "s-42" {
				w.WriteHeader(http.StatusBadRequest)
				_, _ = w.Write([]byte(`{"error":"session required"}`))
				return
			}
			_, _ = w.Write([]byte(`{"jsonrpc":"2.0","id":"tools-list-1","result":{"tools":[{"name":"ping"}]}}`))
		default:
			w.WriteHeader(http.StatusBadRequest)
		}
	}))
	defer upstream.Close()

	svc, _ := setupAIConfigTestSvc(t, nil)
	p := principal.Principal{Kind: principal.KindUser, ID: "u1", TenantID: "default"}
	srv, err := svc.CreateMCPServer(context.Background(), p, SaveMCPServerInput{
		Code: "sse_srv", Name: "需握手服务", EndpointURL: upstream.URL, AuthType: "api_key", Secret: "k123456789",
	})
	if err != nil {
		t.Fatal(err)
	}
	res, err := svc.SyncMCPServer(context.Background(), p, srv.ID)
	if err != nil {
		t.Fatalf("sync with handshake failed: %v", err)
	}
	if !sawInitialize || res.Synced != 1 {
		t.Fatalf("expected initialize fallback and 1 tool, sawInit=%v synced=%d", sawInitialize, res.Synced)
	}
}
