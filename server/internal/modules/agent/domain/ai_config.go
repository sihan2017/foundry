package domain

import (
	"context"
	"time"
)

const (
	MCPAuthNone   = "none"
	MCPAuthBearer = "bearer"
	MCPAuthAPIKey = "api_key"

	MCPRiskRead    = "read"
	MCPRiskConfirm = "confirm"
)

// AIAgent is a tenant-scoped lightweight agent definition (no versioning).
type AIAgent struct {
	ID             string    `json:"id"`
	TenantID       string    `json:"tenant_id"`
	Code           string    `json:"code"`
	Name           string    `json:"name"`
	Description    string    `json:"description"`
	SystemPrompt   string    `json:"system_prompt"`
	DefaultModelID *string   `json:"default_model_id"`
	SkillCodes     []string  `json:"skill_codes"`
	ToolNames      []string  `json:"tool_names"`
	Enabled        bool      `json:"enabled"`
	CreatedAt      time.Time `json:"created_at"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// AISkill is an online-editable Markdown skill definition.
type AISkill struct {
	ID          string    `json:"id"`
	TenantID    string    `json:"tenant_id"`
	Code        string    `json:"code"`
	Name        string    `json:"name"`
	Description string    `json:"description"`
	ContentMD   string    `json:"content_md"`
	Enabled     bool      `json:"enabled"`
	CreatedAt   time.Time `json:"created_at"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// AIMCPServer describes an upstream MCP Streamable HTTP endpoint.
// Credentials are encrypted at rest and never serialized back to clients.
type AIMCPServer struct {
	ID              string     `json:"id"`
	TenantID        string     `json:"tenant_id"`
	Code            string     `json:"code"`
	Name            string     `json:"name"`
	EndpointURL     string     `json:"endpoint_url"`
	AuthType        string     `json:"auth_type"`
	AuthHeader      string     `json:"auth_header"`
	SecretEncrypted string     `json:"-"`
	HasSecret       bool       `json:"has_secret"`
	SecretMask      string     `json:"secret_mask"`
	Enabled         bool       `json:"enabled"`
	LastSyncAt      *time.Time `json:"last_sync_at"`
	LastSyncStatus  string     `json:"last_sync_status"` // "" | ok | error
	LastSyncError   string     `json:"last_sync_error"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

// AIMCPTool is a tool discovered from an MCP server or registered manually.
type AIMCPTool struct {
	ID              string         `json:"id"`
	TenantID        string         `json:"tenant_id"`
	ServerID        string         `json:"server_id"`
	ServerCode      string         `json:"server_code,omitempty"`
	ServerName      string         `json:"server_name,omitempty"`
	QualifiedName   string         `json:"qualified_name"`
	ToolName        string         `json:"tool_name"`
	Description     string         `json:"description"`
	InputSchemaJSON map[string]any `json:"input_schema_json"`
	RiskLevel       string         `json:"risk_level"` // read | confirm
	Enabled         bool           `json:"enabled"`
	UpdatedAt       time.Time      `json:"updated_at"`
}

// BuiltinToolItem is a compact view of a platform built-in tool for binding.
type BuiltinToolItem struct {
	Name           string `json:"name"`
	Title          string `json:"title"`
	Description    string `json:"description"`
	Category       string `json:"category"`
	RiskLevel      string `json:"risk_level"`
	RequireConfirm bool   `json:"require_confirm"`
}

// MCPToolsCatalog combines MCP tools and built-in tools for the Agent editor and MCP page.
type MCPToolsCatalog struct {
	MCPTools     []AIMCPTool       `json:"mcp_tools"`
	BuiltinTools []BuiltinToolItem `json:"builtin_tools"`
}

// AIConfigRepository persists lightweight AI configuration entities.
type AIConfigRepository interface {
	ListAIAgents(ctx context.Context, tenantID string) ([]AIAgent, error)
	GetAIAgent(ctx context.Context, tenantID, id string) (*AIAgent, error)
	GetAIAgentByCode(ctx context.Context, tenantID, code string) (*AIAgent, error)
	CreateAIAgent(ctx context.Context, item *AIAgent) error
	UpdateAIAgent(ctx context.Context, item *AIAgent) error
	DeleteAIAgent(ctx context.Context, tenantID, id string) error

	ListAISkills(ctx context.Context, tenantID string) ([]AISkill, error)
	GetAISkill(ctx context.Context, tenantID, id string) (*AISkill, error)
	GetAISkillByCode(ctx context.Context, tenantID, code string) (*AISkill, error)
	CreateAISkill(ctx context.Context, item *AISkill) error
	UpdateAISkill(ctx context.Context, item *AISkill) error
	DeleteAISkill(ctx context.Context, tenantID, id string) error

	ListMCPServers(ctx context.Context, tenantID string) ([]AIMCPServer, error)
	GetMCPServer(ctx context.Context, tenantID, id string) (*AIMCPServer, error)
	GetMCPServerByCode(ctx context.Context, tenantID, code string) (*AIMCPServer, error)
	GetMCPServerSecret(ctx context.Context, tenantID, id string) (string, error)
	CreateMCPServer(ctx context.Context, item *AIMCPServer, plainSecret string) error
	UpdateMCPServer(ctx context.Context, item *AIMCPServer, plainSecret *string) error
	UpdateMCPServerSyncStatus(ctx context.Context, tenantID, id, status, errMsg string, at time.Time) error
	DeleteMCPServer(ctx context.Context, tenantID, id string) error

	ListMCPTools(ctx context.Context, tenantID string) ([]AIMCPTool, error)
	GetMCPTool(ctx context.Context, tenantID, id string) (*AIMCPTool, error)
	CreateMCPTool(ctx context.Context, item *AIMCPTool) error
	UpdateMCPTool(ctx context.Context, item *AIMCPTool) error
	DeleteMCPTool(ctx context.Context, tenantID, id string) error
	UpsertSyncedMCPTools(ctx context.Context, tenantID, serverID, serverCode string, tools []AIMCPTool) error
}
