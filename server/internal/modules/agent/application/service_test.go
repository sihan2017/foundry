package application

import (
	"context"
	"errors"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

type fakeAuthz struct {
	allowed map[string]bool
}

func (f fakeAuthz) Check(_ context.Context, _ principal.Principal, action string, _ authzdomain.ResourceRef) (authzdomain.Decision, error) {
	return authzdomain.Decision{Allowed: f.allowed[action]}, nil
}

type memModelRepo struct {
	providers []domain.ModelProvider
	items     []domain.ModelProfile
}

func (r *memModelRepo) ListProviders(_ context.Context, tenantID string) ([]domain.ModelProvider, error) {
	var out []domain.ModelProvider
	for _, p := range r.providers {
		if p.TenantID == tenantID {
			out = append(out, p)
		}
	}
	return out, nil
}
func (r *memModelRepo) GetProviderByID(_ context.Context, tenantID, id string) (*domain.ModelProvider, error) {
	for i := range r.providers {
		if r.providers[i].TenantID == tenantID && r.providers[i].ID == id {
			c := r.providers[i]
			return &c, nil
		}
	}
	return nil, nil
}
func (r *memModelRepo) GetProviderByCode(_ context.Context, tenantID, code string) (*domain.ModelProvider, error) {
	for i := range r.providers {
		if r.providers[i].TenantID == tenantID && r.providers[i].Code == code {
			c := r.providers[i]
			return &c, nil
		}
	}
	return nil, nil
}
func (r *memModelRepo) CreateProvider(_ context.Context, p *domain.ModelProvider) error {
	r.providers = append(r.providers, *p)
	return nil
}
func (r *memModelRepo) UpdateProvider(_ context.Context, p *domain.ModelProvider, _ bool) error {
	for i := range r.providers {
		if r.providers[i].ID == p.ID {
			r.providers[i] = *p
		}
	}
	return nil
}
func (r *memModelRepo) DeleteProvider(_ context.Context, _, id string) error {
	for i := range r.providers {
		if r.providers[i].ID == id {
			r.providers = append(r.providers[:i], r.providers[i+1:]...)
			break
		}
	}
	return nil
}

func (r *memModelRepo) List(_ context.Context, tenantID string) ([]domain.ModelProfile, error) {
	var out []domain.ModelProfile
	for _, m := range r.items {
		if m.TenantID == tenantID {
			out = append(out, m)
		}
	}
	return out, nil
}
func (r *memModelRepo) GetByID(_ context.Context, tenantID, id string) (*domain.ModelProfile, error) {
	for i := range r.items {
		if r.items[i].TenantID == tenantID && r.items[i].ID == id {
			c := r.items[i]
			return &c, nil
		}
	}
	return nil, nil
}
func (r *memModelRepo) GetByCode(_ context.Context, tenantID, code string) (*domain.ModelProfile, error) {
	for i := range r.items {
		if r.items[i].TenantID == tenantID && r.items[i].Code == code {
			c := r.items[i]
			return &c, nil
		}
	}
	return nil, nil
}
func (r *memModelRepo) Create(_ context.Context, profile *domain.ModelProfile) error {
	r.items = append(r.items, *profile)
	return nil
}
func (r *memModelRepo) Update(_ context.Context, profile *domain.ModelProfile, _ bool) error {
	for i := range r.items {
		if r.items[i].ID == profile.ID {
			r.items[i] = *profile
		}
	}
	return nil
}
func (r *memModelRepo) Delete(_ context.Context, _, id string) error {
	for i := range r.items {
		if r.items[i].ID == id {
			r.items = append(r.items[:i], r.items[i+1:]...)
			break
		}
	}
	return nil
}

type fakeInvoker struct {
	fn func(profile domain.ModelProfile, messages []domain.ChatMessage, tools []domain.ToolDef) (domain.ChatMessage, error)
}

func (f fakeInvoker) Generate(_ context.Context, profile domain.ModelProfile, messages []domain.ChatMessage, tools []domain.ToolDef) (domain.ChatMessage, error) {
	return f.fn(profile, messages, tools)
}

func (f fakeInvoker) TestConnection(_ context.Context, _ domain.ModelProfile) (string, int64, error) {
	return "OK", 42, nil
}

func TestServiceAutomaticFallbackRoutingAndVisionRouting(t *testing.T) {
	reg := domain.NewToolRegistry()
	now := time.Now().UTC()
	repo := &memModelRepo{
		items: []domain.ModelProfile{
			{
				ID: "m-primary", TenantID: "default", ProviderID: "p-1", ProviderName: "公司网关", ProviderEnabled: true,
				Code: "primary-text", Name: "主模型",
				Provider: "openai_compatible", Model: "deepseek-chat", APIKey: "k1",
				Enabled: true, IsDefault: true, Priority: 10, FallbackIDs: []string{"m-backup"},
				ContextWindow: 64000, MaxHistoryMessages: 10, SupportsTools: true, SupportsVision: false,
				CreatedAt: now,
			},
			{
				ID: "m-disabled-prov", TenantID: "default", ProviderID: "p-off", ProviderName: "已停用供应商", ProviderEnabled: false,
				Code: "off-model", Name: "被停用供应商的模型",
				Provider: "openai", Model: "gpt-4o-mini", APIKey: "k-off",
				Enabled: true, IsDefault: false, Priority: 15,
				CreatedAt: now.Add(500 * time.Millisecond),
			},
			{
				ID: "m-backup", TenantID: "default", ProviderID: "p-2", ProviderName: "OpenAI", ProviderEnabled: true,
				Code: "backup-vision", Name: "备用多模态模型",
				Provider: "openai", Model: "gpt-4o", APIKey: "k2",
				Enabled: true, IsDefault: false, Priority: 20,
				ContextWindow: 128000, MaxHistoryMessages: 20, SupportsTools: true, SupportsVision: true,
				CreatedAt: now.Add(time.Second),
			},
		},
	}

	called := []string{}
	invoker := fakeInvoker{
		fn: func(profile domain.ModelProfile, _ []domain.ChatMessage, _ []domain.ToolDef) (domain.ChatMessage, error) {
			called = append(called, profile.Code)
			if profile.Code == "primary-text" {
				return domain.ChatMessage{}, errors.New("upstream 429 rate limited")
			}
			return domain.ChatMessage{Role: domain.RoleAssistant, Content: "来自备用模型的成功回答"}, nil
		},
	}

	svc := NewService(reg, repo, invoker, fakeAuthz{}, 5)
	p := principal.Principal{ID: "u-1", TenantID: "default", Username: "admin", DisplayName: "管理员"}

	res, err := svc.Chat(context.Background(), p, ChatInput{Message: "你好"})
	if err != nil {
		t.Fatalf("unexpected error: %v", err)
	}
	if !res.FallbackUsed || res.ActiveModelID != "m-backup" {
		t.Fatalf("expected fallback to m-backup, got fallback=%v active=%s", res.FallbackUsed, res.ActiveModelID)
	}
	for _, c := range called {
		if c == "off-model" {
			t.Fatalf("model under disabled provider should never be invoked")
		}
	}

	called = nil
	res2, err := svc.Chat(context.Background(), p, ChatInput{
		Message: "分析这张截图",
		Images:  []domain.ImageAttachment{{Name: "a.png", DataURL: "data:image/png;base64,AAAA"}},
	})
	if err != nil {
		t.Fatalf("unexpected vision error: %v", err)
	}
	if len(called) != 1 || called[0] != "backup-vision" {
		t.Fatalf("expected only vision model to be called, got %v", called)
	}
	if len(res2.RouteAttempts) != 2 || res2.RouteAttempts[0].Status != "skipped" || res2.RouteAttempts[1].Status != "ok" {
		t.Fatalf("unexpected vision route attempts: %+v", res2.RouteAttempts)
	}
}

func TestServicePermissionFilterAndConfirmGate(t *testing.T) {
	reg := domain.NewToolRegistry()
	writeCalled := 0
	reg.Register(domain.ToolDef{
		Name: "secret_read", Title: "机密读取", RequiredPerm: "secret:read", RiskLevel: domain.RiskRead,
		Execute: func(_ context.Context, _ principal.Principal, _ map[string]any) (string, error) { return "secret", nil },
	})
	reg.Register(domain.ToolDef{
		Name: "create_item", Title: "创建业务记录", RequiredPerm: "item:write", RiskLevel: domain.RiskConfirm,
		Execute: func(_ context.Context, _ principal.Principal, _ map[string]any) (string, error) {
			writeCalled++
			return "created-ok", nil
		},
	})

	repo := &memModelRepo{
		items: []domain.ModelProfile{{
			ID: "m1", TenantID: "default", ProviderID: "p1", ProviderEnabled: true,
			Code: "m1", Name: "M1", Provider: "openai",
			Model: "gpt-4o-mini", APIKey: "k1", Enabled: true, IsDefault: true, SupportsTools: true,
		}},
	}
	invoker := fakeInvoker{
		fn: func(_ domain.ModelProfile, _ []domain.ChatMessage, tools []domain.ToolDef) (domain.ChatMessage, error) {
			for _, td := range tools {
				if td.Name == "secret_read" {
					t.Errorf("unauthorized tool secret_read should not be visible")
				}
			}
			return domain.ChatMessage{
				Role: domain.RoleAssistant,
				ToolCalls: []domain.ToolInvocation{{
					ID: "tc-1", Name: "create_item", Arguments: map[string]any{"name": "测试"},
				}},
			}, nil
		},
	}

	svc := NewService(reg, repo, invoker, fakeAuthz{allowed: map[string]bool{"item:write": true}}, 5)
	owner := principal.Principal{ID: "u-owner", TenantID: "default"}
	other := principal.Principal{ID: "u-other", TenantID: "default"}

	res, err := svc.Chat(context.Background(), owner, ChatInput{Message: "帮我建一条记录"})
	if err != nil {
		t.Fatalf("chat failed: %v", err)
	}
	if writeCalled != 0 || len(res.PendingActions) != 1 {
		t.Fatalf("expected pending action before execution, writeCalled=%d pending=%d", writeCalled, len(res.PendingActions))
	}

	actID := res.PendingActions[0].ID
	if _, err := svc.ConfirmAction(context.Background(), other, actID); err == nil {
		t.Fatalf("expected cross-user confirmation to fail")
	}

	confirmed, err := svc.ConfirmAction(context.Background(), owner, actID)
	if err != nil {
		t.Fatalf("owner confirm failed: %v", err)
	}
	if writeCalled != 1 || confirmed.Action.Status != domain.ActionApproved {
		t.Fatalf("expected action executed once and approved")
	}
}

func TestConfirmAction_ConcurrentExecutesOnce(t *testing.T) {
	var runs atomic.Int32
	reg := domain.NewToolRegistry()
	reg.Register(domain.ToolDef{
		Name:         "create_item",
		Description:  "create",
		RiskLevel:    domain.RiskConfirm,
		RequiredPerm: "item:write",
		ResourceType: "item",
		Execute: func(_ context.Context, _ principal.Principal, _ map[string]any) (string, error) {
			time.Sleep(30 * time.Millisecond)
			runs.Add(1)
			return "ok", nil
		},
	})
	repo := &memModelRepo{
		items: []domain.ModelProfile{{
			ID: "m1", TenantID: "default", ProviderID: "p1", ProviderEnabled: true,
			Code: "m1", Name: "M1", Provider: "openai",
			Model: "gpt-4o-mini", APIKey: "k1", Enabled: true, IsDefault: true, SupportsTools: true,
		}},
	}
	invoker := fakeInvoker{
		fn: func(_ domain.ModelProfile, _ []domain.ChatMessage, _ []domain.ToolDef) (domain.ChatMessage, error) {
			return domain.ChatMessage{
				Role: domain.RoleAssistant,
				ToolCalls: []domain.ToolInvocation{{
					ID: "tc-1", Name: "create_item", Arguments: map[string]any{"name": "并发"},
				}},
			}, nil
		},
	}
	svc := NewService(reg, repo, invoker, fakeAuthz{allowed: map[string]bool{"item:write": true}}, 5)
	owner := principal.Principal{ID: "u-owner", TenantID: "default"}
	res, err := svc.Chat(context.Background(), owner, ChatInput{Message: "执行"})
	if err != nil || len(res.PendingActions) != 1 {
		t.Fatalf("chat failed: %v", err)
	}
	actID := res.PendingActions[0].ID

	var wg sync.WaitGroup
	errs := make(chan error, 2)
	for range 2 {
		wg.Add(1)
		go func() {
			defer wg.Done()
			_, err := svc.ConfirmAction(context.Background(), owner, actID)
			errs <- err
		}()
	}
	wg.Wait()
	close(errs)

	successes, failures := 0, 0
	for err := range errs {
		if err == nil {
			successes++
		} else {
			failures++
		}
	}
	if runs.Load() != 1 || successes != 1 || failures != 1 {
		t.Fatalf("expected exactly one execution, got runs=%d successes=%d failures=%d", runs.Load(), successes, failures)
	}
}
