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
	svc.SetAIConfigService(application.NewAIConfigService(svc, infrastructure.NewPgAIConfigRepository(gormDB, box)))
	return &Module{
		Service: svc,
		Handler: agenthttp.NewHandler(svc, authzSvc),
	}
}

// RegisterPermissions declares the AI Models configuration page, actions, and endpoints.
func RegisterPermissions(reg *authzdomain.Registry) {
	reg.RegisterResourceType(
		authzdomain.ResourceTypeDef{
			Name:          "agent.model",
			DisplayName:   "AI 模型配置",
			DisplayNameEn: "AI Models",
			Description:   "管理平台内接入的 AI 模型供应商、多模型参数与自动回退路由",
		},
		authzdomain.ResourceTypeDef{
			Name:          "agent.ai_agent",
			DisplayName:   "Agent 定义",
			DisplayNameEn: "Agent Definitions",
			Description:   "管理智能体提示词、默认模型、技能与工具绑定",
		},
		authzdomain.ResourceTypeDef{
			Name:          "agent.ai_skill",
			DisplayName:   "AI 技能",
			DisplayNameEn: "AI Skills",
			Description:   "维护智能体可复用的 Markdown 技能说明",
		},
		authzdomain.ResourceTypeDef{
			Name:          "agent.mcp",
			DisplayName:   "MCP 服务与工具",
			DisplayNameEn: "MCP Servers & Tools",
			Description:   "登记 MCP 上游服务、同步工具目录并配置工具风险等级",
		},
	)
	reg.RegisterPermission(
		authzdomain.PermissionDef{
			Code: "menu:ai_config", Name: "AI 配置", NameEn: "AI Configuration",
			Type: authzdomain.PermMenu, MenuIcon: "Sparkles",
			SortOrder: 45, TitleKey: "nav.aiConfig",
		},
		authzdomain.PermissionDef{
			Code: "menu:ai_models", Name: "模型与供应商", NameEn: "Models & Providers",
			Type: authzdomain.PermMenu, MenuPath: "/ai-models", MenuIcon: "Brain",
			SortOrder: 46, TitleKey: "nav.aiModels", ParentCode: "menu:ai_config",
			PageRequires: "api:agent.provider.list",
		},
		authzdomain.PermissionDef{
			Code: "menu:ai_agents", Name: "Agent 定义", NameEn: "Agents",
			Type: authzdomain.PermMenu, MenuPath: "/ai/agents", MenuIcon: "Bot",
			SortOrder: 47, TitleKey: "nav.aiAgents", ParentCode: "menu:ai_config", ResourceType: "agent.ai_agent",
			PageRequires: "api:agent.ai_agent.list",
		},
		authzdomain.PermissionDef{
			Code: "menu:ai_skills", Name: "技能清单", NameEn: "Skills",
			Type: authzdomain.PermMenu, MenuPath: "/ai/skills", MenuIcon: "BookOpen",
			SortOrder: 48, TitleKey: "nav.aiSkills", ParentCode: "menu:ai_config", ResourceType: "agent.ai_skill",
			PageRequires: "api:agent.ai_skill.list",
		},
		authzdomain.PermissionDef{
			Code: "menu:ai_mcp", Name: "MCP 工具", NameEn: "MCP Tools",
			Type: authzdomain.PermMenu, MenuPath: "/ai/mcp", MenuIcon: "PlugZap",
			SortOrder: 49, TitleKey: "nav.aiMcp", ParentCode: "menu:ai_config", ResourceType: "agent.mcp",
			PageRequires: "api:agent.mcp.server.list",
		},
		authzdomain.PermissionDef{
			Code: "agent:model:read", Name: "查看 AI 模型配置", NameEn: "View AI Models",
			Type: authzdomain.PermAction, ResourceType: "agent.model", ParentCode: "menu:ai_models",
		},
		authzdomain.PermissionDef{
			Code: "agent:model:write", Name: "维护/测试 AI 模型配置", NameEn: "Manage AI Models",
			Type: authzdomain.PermAction, ResourceType: "agent.model", ParentCode: "menu:ai_models",
		},
		authzdomain.PermissionDef{
			Code: "agent:ai_agent:read", Name: "查看 Agent 定义", NameEn: "View Agents",
			Type: authzdomain.PermAction, ResourceType: "agent.ai_agent", ParentCode: "menu:ai_agents",
		},
		authzdomain.PermissionDef{
			Code: "agent:ai_agent:write", Name: "维护 Agent 定义", NameEn: "Manage Agents",
			Type: authzdomain.PermAction, ResourceType: "agent.ai_agent", ParentCode: "menu:ai_agents",
		},
		authzdomain.PermissionDef{
			Code: "agent:ai_skill:read", Name: "查看技能清单", NameEn: "View Skills",
			Type: authzdomain.PermAction, ResourceType: "agent.ai_skill", ParentCode: "menu:ai_skills",
		},
		authzdomain.PermissionDef{
			Code: "agent:ai_skill:write", Name: "维护技能内容", NameEn: "Manage Skills",
			Type: authzdomain.PermAction, ResourceType: "agent.ai_skill", ParentCode: "menu:ai_skills",
		},
		authzdomain.PermissionDef{
			Code: "agent:mcp:read", Name: "查看 MCP 服务与工具", NameEn: "View MCP Servers & Tools",
			Type: authzdomain.PermAction, ResourceType: "agent.mcp", ParentCode: "menu:ai_mcp",
		},
		authzdomain.PermissionDef{
			Code: "agent:mcp:write", Name: "维护/同步 MCP 服务与工具", NameEn: "Manage MCP Servers & Tools",
			Type: authzdomain.PermAction, ResourceType: "agent.mcp", ParentCode: "menu:ai_mcp",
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
	reg.RegisterPageResources("menu:ai_agents", []authzdomain.PageEndpoint{
		{Key: "agent.ai_agent.list", Method: "GET", Path: "/ai/agents", Action: "agent:ai_agent:read", ResourceType: "agent.ai_agent", Name: "Agent 定义列表"},
		{Key: "agent.ai_agent.create", Method: "POST", Path: "/ai/agents", Action: "agent:ai_agent:write", ResourceType: "agent.ai_agent", Name: "新增 Agent 定义"},
		{Key: "agent.ai_agent.update", Method: "PUT", Path: "/ai/agents/:id", Action: "agent:ai_agent:write", ResourceType: "agent.ai_agent", Name: "编辑 Agent 定义"},
		{Key: "agent.ai_agent.delete", Method: "DELETE", Path: "/ai/agents/:id", Action: "agent:ai_agent:write", ResourceType: "agent.ai_agent", Name: "删除 Agent 定义"},
	})
	reg.RegisterPageResources("menu:ai_skills", []authzdomain.PageEndpoint{
		{Key: "agent.ai_skill.list", Method: "GET", Path: "/ai/skills", Action: "agent:ai_skill:read", ResourceType: "agent.ai_skill", Name: "技能列表"},
		{Key: "agent.ai_skill.create", Method: "POST", Path: "/ai/skills", Action: "agent:ai_skill:write", ResourceType: "agent.ai_skill", Name: "新增技能"},
		{Key: "agent.ai_skill.update", Method: "PUT", Path: "/ai/skills/:id", Action: "agent:ai_skill:write", ResourceType: "agent.ai_skill", Name: "编辑技能"},
		{Key: "agent.ai_skill.delete", Method: "DELETE", Path: "/ai/skills/:id", Action: "agent:ai_skill:write", ResourceType: "agent.ai_skill", Name: "删除技能"},
	})
	reg.RegisterPageResources("menu:ai_mcp", []authzdomain.PageEndpoint{
		{Key: "agent.mcp.server.list", Method: "GET", Path: "/ai/mcp/servers", Action: "agent:mcp:read", ResourceType: "agent.mcp", Name: "MCP 服务列表"},
		{Key: "agent.mcp.server.create", Method: "POST", Path: "/ai/mcp/servers", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "登记 MCP 服务"},
		{Key: "agent.mcp.server.update", Method: "PUT", Path: "/ai/mcp/servers/:id", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "编辑 MCP 服务"},
		{Key: "agent.mcp.server.delete", Method: "DELETE", Path: "/ai/mcp/servers/:id", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "删除 MCP 服务"},
		{Key: "agent.mcp.server.sync", Method: "POST", Path: "/ai/mcp/servers/:id/sync", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "同步 MCP 工具"},
		{Key: "agent.mcp.tools.list", Method: "GET", Path: "/ai/mcp/tools", Action: "agent:mcp:read", ResourceType: "agent.mcp", Name: "工具目录"},
		{Key: "agent.mcp.tools.create", Method: "POST", Path: "/ai/mcp/tools", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "手工登记 MCP 工具"},
		{Key: "agent.mcp.tools.update", Method: "PUT", Path: "/ai/mcp/tools/:id", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "修改 MCP 工具风险与状态"},
		{Key: "agent.mcp.tools.delete", Method: "DELETE", Path: "/ai/mcp/tools/:id", Action: "agent:mcp:write", ResourceType: "agent.mcp", Name: "删除 MCP 工具"},
	})
}
