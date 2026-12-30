package agent

import (
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/application"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/infrastructure"
	agenthttp "github.com/zhoujian/go-react-admin/server/internal/modules/agent/interfaces/http"
	authzapp "github.com/zhoujian/go-react-admin/server/internal/modules/authz/application"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	"github.com/zhoujian/go-react-admin/server/internal/platform/config"
	"gorm.io/gorm"
)

type Module struct {
	Service *application.Service
	Handler *agenthttp.Handler
}

func NewModule(
	cfg config.AgentConfig,
	cryptoSecret string,
	gormDB *gorm.DB,
	authzSvc *authzapp.AuthzService,
) *Module {
	reg := domain.NewToolRegistry()
	box := infrastructure.NewSecretBox(cryptoSecret)
	repo := infrastructure.NewPgModelProfileRepository(gormDB, box)
	invoker := infrastructure.NewEinoModelFactory()
	svc := application.NewService(reg, repo, invoker, authzSvc, cfg.MaxSteps)
	svc.SetModelDiscoverer(invoker)
	svc.SetToolPolicyRepository(infrastructure.NewPgToolPolicyRepository(gormDB))
	svc.SetSessionRepository(infrastructure.NewPgSessionRepository(gormDB))
	return &Module{
		Service: svc,
		Handler: agenthttp.NewHandler(svc, authzSvc),
	}
}

// RegisterPermissions declares the AI Models configuration page, actions, and endpoints.
func RegisterPermissions(reg *authzdomain.Registry) {
	reg.RegisterResourceType(authzdomain.ResourceTypeDef{
		Name:          "agent.model",
		DisplayName:   "AI 模型配置",
		DisplayNameEn: "AI Models",
		Description:   "管理平台内接入的 AI 模型供应商、多模型参数与自动回退路由",
	})
	reg.RegisterPermission(
		authzdomain.PermissionDef{
			Code: "menu:ai_models", Name: "AI 模型配置", NameEn: "AI Models",
			Type: authzdomain.PermMenu, MenuPath: "/ai-models", MenuIcon: "Sparkles",
			SortOrder: 52, TitleKey: "nav.aiModels", ParentCode: "menu:system",
			PageRequires: "api:agent.provider.list",
		},
		authzdomain.PermissionDef{
			Code: "agent:model:read", Name: "查看 AI 模型配置", NameEn: "View AI Models",
			Type: authzdomain.PermAction, ResourceType: "agent.model", ParentCode: "menu:ai_models",
		},
		authzdomain.PermissionDef{
			Code: "agent:model:write", Name: "维护/测试 AI 模型配置", NameEn: "Manage AI Models",
			Type: authzdomain.PermAction, ResourceType: "agent.model", ParentCode: "menu:ai_models",
		},
	)
	reg.RegisterPageResources("menu:ai_models", []authzdomain.PageEndpoint{
		{Key: "agent.provider.list", Method: "GET", Path: "/agent/providers", Action: "agent:model:read", ResourceType: "agent.model", Name: "模型供应商列表"},
		{Key: "agent.provider.discover", Method: "POST", Path: "/agent/providers/discover-models", Action: "agent:model:write", ResourceType: "agent.model", Name: "自动探测供应商模型"},
		{Key: "agent.provider.create", Method: "POST", Path: "/agent/providers", Action: "agent:model:write", ResourceType: "agent.model", Name: "新增模型供应商"},
		{Key: "agent.provider.update", Method: "PUT", Path: "/agent/providers/:id", Action: "agent:model:write", ResourceType: "agent.model", Name: "编辑模型供应商"},
		{Key: "agent.provider.delete", Method: "DELETE", Path: "/agent/providers/:id", Action: "agent:model:write", ResourceType: "agent.model", Name: "删除模型供应商"},
		{Key: "agent.model.list", Method: "GET", Path: "/agent/models", Action: "agent:model:read", ResourceType: "agent.model", Name: "模型列表"},
		{Key: "agent.model.create", Method: "POST", Path: "/agent/models", Action: "agent:model:write", ResourceType: "agent.model", Name: "新增模型"},
		{Key: "agent.model.update", Method: "PUT", Path: "/agent/models/:id", Action: "agent:model:write", ResourceType: "agent.model", Name: "编辑模型"},
		{Key: "agent.model.delete", Method: "DELETE", Path: "/agent/models/:id", Action: "agent:model:write", ResourceType: "agent.model", Name: "删除模型"},
		{Key: "agent.model.test", Method: "POST", Path: "/agent/models/:id/test", Action: "agent:model:write", ResourceType: "agent.model", Name: "测试模型连通性"},
		{Key: "agent.tool_policy.list", Method: "GET", Path: "/agent/tool-policies", Action: "agent:model:read", ResourceType: "agent.model", Name: "工具确认策略列表"},
		{Key: "agent.tool_policy.update", Method: "PUT", Path: "/agent/tool-policies/:tool_name", Action: "agent:model:write", ResourceType: "agent.model", Name: "修改工具确认策略"},
	},
		authzdomain.PageControl{Key: "ai_models:manage", Name: "AI 模型管理操作", TitleKey: "catalog.aiModelsManage", Action: "agent:model:write", Type: authzdomain.PermButton},
	)
}
