package application

import (
	"strings"
	"testing"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

func makeSamplePlatformTools() []domain.ToolDef {
	return []domain.ToolDef{
		{Name: "get_org_overview", Title: "组织概览", Category: "org", RiskLevel: domain.RiskRead},
		{Name: "search_users", Title: "查询员工", Category: "org", RiskLevel: domain.RiskRead},
		{Name: "create_user", Title: "新增员工", Category: "org", RiskLevel: domain.RiskConfirm},
		{Name: "list_roles", Title: "角色列表", Category: "authz", RiskLevel: domain.RiskRead},
		{Name: "grant_role_binding", Title: "授予角色", Category: "authz", RiskLevel: domain.RiskConfirm},
		{Name: "list_dyn_models", Title: "台账模型", Category: "meta", RiskLevel: domain.RiskRead},
		{Name: "query_audit_logs", Title: "审计日志", Category: "system", RiskLevel: domain.RiskRead},
	}
}

func TestStaticSystemPromptIsPrefixCacheStable(t *testing.T) {
	tools := makeSamplePlatformTools()
	p1 := buildStaticSystemPrompt(tools, true)
	p2 := buildStaticSystemPrompt(tools, true)
	if p1 != p2 {
		t.Fatalf("static system prompt must be byte-for-byte deterministic")
	}
	// Ensure zero volatile per-user/per-route data leaks into system prompt.
	for _, forbidden := range []string{"周明远", "@admin", "/users", "当前操作用户"} {
		if strings.Contains(p1, forbidden) {
			t.Fatalf("static system prompt must not contain dynamic token %q", forbidden)
		}
	}
	// Dynamic runtime context must be appended at the very end of the user turn.
	uMsg := appendDynamicRuntimeContext("查组织", principal.Principal{
		ID:          "u1",
		Username:    "admin",
		DisplayName: "周明远",
		TenantID:    "default",
	}, "plan", map[string]any{"route": "/users"}, []string{"org"})

	if !strings.HasPrefix(uMsg, "查组织") {
		t.Fatalf("expected user message to start with user content")
	}
	if !strings.Contains(uMsg, "<runtime_context>") || !strings.Contains(uMsg, "周明远") || !strings.Contains(uMsg, "/users") {
		t.Fatalf("expected trailing runtime_context block, got: %s", uMsg)
	}
}

func TestProgressiveToolPackLoadUnloadAndLRUEviction(t *testing.T) {
	tools := makeSamplePlatformTools()

	// Initially, with progressive=true and no loaded packs, only meta-tools are mounted.
	initial := assembleActiveTools(tools, "plan", true, nil)
	if len(initial) != 3 {
		t.Fatalf("expected 3 core meta-tools initially, got %d", len(initial))
	}

	// Load org + authz (2 packs = cap).
	packs, loaded, evicted, invalid := applyLoadPacks(nil, []string{"org", "authz"}, tools)
	if len(loaded) != 2 || len(evicted) != 0 || len(invalid) != 0 {
		t.Fatalf("unexpected load result: loaded=%v evicted=%v invalid=%v", loaded, evicted, invalid)
	}
	mounted := assembleActiveTools(tools, "plan", true, packs)
	// 3 meta + 3 org + 2 authz = 8
	if len(mounted) != 8 {
		t.Fatalf("expected 8 mounted tools after loading org+authz, got %d", len(mounted))
	}

	// Load a 3rd pack ("meta"): must LRU-evict "org" to stay within maxLoadedPacksPerTurn=2.
	packs, loaded, evicted, _ = applyLoadPacks(packs, []string{"meta"}, tools)
	if len(evicted) != 1 || evicted[0] != "org" {
		t.Fatalf("expected LRU eviction of org, got evicted=%v packs=%v", evicted, packs)
	}
	if len(packs) != 2 || packs[0] != "authz" || packs[1] != "meta" {
		t.Fatalf("expected packs [authz meta], got %v", packs)
	}

	// Unload all packs frees context back to 3 core meta-tools.
	packs, removed := applyUnloadPacks(packs, []string{"all"})
	if len(packs) != 0 || len(removed) != 2 {
		t.Fatalf("expected all packs unloaded, got packs=%v removed=%v", packs, removed)
	}
	afterUnload := assembleActiveTools(tools, "plan", true, packs)
	if len(afterUnload) != 3 {
		t.Fatalf("expected 3 core meta-tools after unload all, got %d", len(afterUnload))
	}
}
