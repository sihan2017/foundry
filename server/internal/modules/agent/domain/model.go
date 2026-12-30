package domain

import (
	"context"
	"sort"
	"sync"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

// RiskLevel governs whether a tool can execute immediately or requires explicit
// human-in-the-loop confirmation before mutating state.
type RiskLevel string

const (
	RiskRead    RiskLevel = "read"
	RiskConfirm RiskLevel = "confirm"
)

// ParamSpec describes one JSON parameter accepted by an agent tool.
type ParamSpec struct {
	Type        string // string | number | integer | boolean | object
	Description string
	Required    bool
	Enum        []string
}

// ToolDef defines a domain capability exposed to the Foundry Agent.
type ToolDef struct {
	Name         string
	Title        string
	Description  string
	Category     string // org | authz | iam | orgsync | meta | system
	RiskLevel    RiskLevel
	RequiredPerm string
	ResourceType string
	Parameters   map[string]ParamSpec
	Execute      func(ctx context.Context, p principal.Principal, args map[string]any) (string, error)
}

// ToolSummary is the public metadata returned to the UI.
type ToolSummary struct {
	Name        string               `json:"name"`
	Title       string               `json:"title"`
	Description string               `json:"description"`
	Category    string               `json:"category,omitempty"`
	RiskLevel   RiskLevel            `json:"risk_level"`
	Parameters  map[string]ParamSpec `json:"parameters,omitempty"`
}

// ToolPolicy stores a per-tenant override for whether a write/confirm tool requires human approval.
type ToolPolicy struct {
	TenantID       string    `json:"tenant_id"`
	ToolName       string    `json:"tool_name"`
	RequireConfirm bool      `json:"require_confirm"`
	UpdatedBy      string    `json:"updated_by,omitempty"`
	UpdatedAt      time.Time `json:"updated_at"`
}

// ToolPolicyView is the merged view of a registered tool and its tenant approval policy.
type ToolPolicyView struct {
	Name           string     `json:"name"`
	Title          string     `json:"title"`
	Description    string     `json:"description"`
	Category       string     `json:"category"`
	RiskLevel      RiskLevel  `json:"risk_level"`
	RequiredPerm   string     `json:"required_perm,omitempty"`
	RequireConfirm bool       `json:"require_confirm"`
	IsOverride     bool       `json:"is_override"`
	UpdatedBy      string     `json:"updated_by,omitempty"`
	UpdatedAt      *time.Time `json:"updated_at,omitempty"`
}

// ToolPolicyRepository persists per-tenant tool approval policies.
type ToolPolicyRepository interface {
	ListToolPolicies(ctx context.Context, tenantID string) ([]ToolPolicy, error)
	UpsertToolPolicy(ctx context.Context, policy ToolPolicy) error
}

// ToolPackMeta describes one progressively loaded domain tool pack.
type ToolPackMeta struct {
	ID          string
	Title       string
	Description string
}

// ToolRegistry holds all business tools and optional custom domain packs
// registered by modules and host extensions at bootstrap time.
type ToolRegistry struct {
	mu    sync.RWMutex
	tools map[string]ToolDef
	packs map[string]ToolPackMeta
}

func NewToolRegistry() *ToolRegistry {
	return &ToolRegistry{
		tools: make(map[string]ToolDef),
		packs: make(map[string]ToolPackMeta),
	}
}

func (r *ToolRegistry) RegisterPack(meta ToolPackMeta) {
	if meta.ID == "" {
		return
	}
	if meta.Title == "" {
		meta.Title = meta.ID
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.packs == nil {
		r.packs = make(map[string]ToolPackMeta)
	}
	r.packs[meta.ID] = meta
}

func (r *ToolRegistry) Packs() []ToolPackMeta {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]ToolPackMeta, 0, len(r.packs))
	for _, p := range r.packs {
		out = append(out, p)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

func (r *ToolRegistry) Register(def ToolDef) {
	if def.Name == "" || def.Execute == nil {
		return
	}
	if def.RiskLevel == "" {
		def.RiskLevel = RiskRead
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	r.tools[def.Name] = def
}

func (r *ToolRegistry) Get(name string) (ToolDef, bool) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	def, ok := r.tools[name]
	return def, ok
}

func (r *ToolRegistry) List() []ToolDef {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]ToolDef, 0, len(r.tools))
	for _, t := range r.tools {
		out = append(out, t)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].Name < out[j].Name })
	return out
}

// ModelProvider represents an AI model vendor/gateway account hosting multiple models.
type ModelProvider struct {
	ID             string         `json:"id"`
	TenantID       string         `json:"tenant_id"`
	Code           string         `json:"code"`
	Name           string         `json:"name"`
	Description    string         `json:"description"`
	Protocol       string         `json:"protocol"` // openai_compatible | openai | azure_openai
	BaseURL        string         `json:"base_url"`
	APIKey         string         `json:"-"` // Never serialized to JSON responses
	APIKeyMask     string         `json:"api_key_mask"`
	HasAPIKey      bool           `json:"has_api_key"`
	ByAzure        bool           `json:"by_azure"`
	APIVersion     string         `json:"api_version"`
	TimeoutSeconds int            `json:"timeout_seconds"`
	Enabled        bool           `json:"enabled"`
	Models         []ModelProfile `json:"models,omitempty"`
	CreatedAt      time.Time      `json:"created_at"`
	UpdatedAt      time.Time      `json:"updated_at"`
}

// ModelProfile stores a concrete model configuration belonging to a ModelProvider.
type ModelProfile struct {
	ID                  string         `json:"id"`
	TenantID            string         `json:"tenant_id"`
	ProviderID          string         `json:"provider_id"`
	ProviderName        string         `json:"provider_name,omitempty"`
	ProviderEnabled     bool           `json:"provider_enabled"`
	Code                string         `json:"code"`
	Name                string         `json:"name"`
	Description         string         `json:"description"`
	Provider            string         `json:"provider"` // Inherited protocol: openai | openai_compatible | azure_openai
	BaseURL             string         `json:"base_url"`
	APIKey              string         `json:"-"` // Inherited from parent ModelProvider
	APIKeyMask          string         `json:"api_key_mask"`
	HasAPIKey           bool           `json:"has_api_key"`
	Model               string         `json:"model"`
	ByAzure             bool           `json:"by_azure"`
	APIVersion          string         `json:"api_version"`
	Enabled             bool           `json:"enabled"`
	IsDefault           bool           `json:"is_default"`
	Priority            int            `json:"priority"`
	FallbackIDs         []string       `json:"fallback_ids"`
	ContextWindow       int            `json:"context_window"`
	MaxInputTokens      *int           `json:"max_input_tokens,omitempty"`
	MaxHistoryMessages  int            `json:"max_history_messages"`
	MaxTokens           *int           `json:"max_tokens,omitempty"`
	MaxCompletionTokens *int           `json:"max_completion_tokens,omitempty"`
	Temperature         *float32       `json:"temperature,omitempty"`
	TopP                *float32       `json:"top_p,omitempty"`
	PresencePenalty     *float32       `json:"presence_penalty,omitempty"`
	FrequencyPenalty    *float32       `json:"frequency_penalty,omitempty"`
	Seed                *int           `json:"seed,omitempty"`
	TimeoutSeconds      int            `json:"timeout_seconds"`
	ReasoningEffort     string         `json:"reasoning_effort"` // "" | low | medium | high
	StopSequences       []string       `json:"stop_sequences"`
	ExtraFields         map[string]any `json:"extra_fields,omitempty"`
	SupportsVision      bool           `json:"supports_vision"`
	SupportsTools       bool           `json:"supports_tools"`
	SupportsReasoning   bool           `json:"supports_reasoning"`
	ImageDetail         string         `json:"image_detail"` // auto | low | high
	CreatedAt           time.Time      `json:"created_at"`
	UpdatedAt           time.Time      `json:"updated_at"`
}

// PublicModelSummary is the lightweight model metadata returned to any authenticated user in the chat UI.
type PublicModelSummary struct {
	ID                string `json:"id"`
	ProviderID        string `json:"provider_id,omitempty"`
	ProviderName      string `json:"provider_name,omitempty"`
	Code              string `json:"code"`
	Name              string `json:"name"`
	Provider          string `json:"provider"`
	Model             string `json:"model"`
	IsDefault         bool   `json:"is_default"`
	Priority          int    `json:"priority"`
	ContextWindow     int    `json:"context_window"`
	SupportsVision    bool   `json:"supports_vision"`
	SupportsTools     bool   `json:"supports_tools"`
	SupportsReasoning bool   `json:"supports_reasoning"`
}

func (m ModelProfile) ToPublicSummary() PublicModelSummary {
	return PublicModelSummary{
		ID:                m.ID,
		ProviderID:        m.ProviderID,
		ProviderName:      m.ProviderName,
		Code:              m.Code,
		Name:              m.Name,
		Provider:          m.Provider,
		Model:             m.Model,
		IsDefault:         m.IsDefault,
		Priority:          m.Priority,
		ContextWindow:     m.ContextWindow,
		SupportsVision:    m.SupportsVision,
		SupportsTools:     m.SupportsTools,
		SupportsReasoning: m.SupportsReasoning,
	}
}

// ModelAttempt traces each model tried during automatic fallback routing.
type ModelAttempt struct {
	ProfileID string `json:"profile_id"`
	Code      string `json:"code"`
	Name      string `json:"name"`
	Model     string `json:"model"`
	Status    string `json:"status"` // ok | failed | skipped
	LatencyMs int64  `json:"latency_ms"`
	Error     string `json:"error,omitempty"`
}

// ImageAttachment carries an image input for multimodal (vision) chat models.
type ImageAttachment struct {
	Name     string `json:"name,omitempty"`
	MIMEType string `json:"mime_type,omitempty"`
	DataURL  string `json:"data_url,omitempty"`
	URL      string `json:"url,omitempty"`
	Detail   string `json:"detail,omitempty"` // auto | low | high
}

// FileAttachment carries a general file attachment (text/document/data) sent with a prompt.
type FileAttachment struct {
	Name     string `json:"name,omitempty"`
	MIMEType string `json:"mime_type,omitempty"`
	Size     int64  `json:"size,omitempty"`
	Content  string `json:"content,omitempty"`
}

type MessageRole string

const (
	RoleSystem    MessageRole = "system"
	RoleUser      MessageRole = "user"
	RoleAssistant MessageRole = "assistant"
	RoleTool      MessageRole = "tool"
)

type ToolInvocation struct {
	ID        string         `json:"id"`
	Name      string         `json:"name"`
	Arguments map[string]any `json:"arguments"`
	RawArgs   string         `json:"-"`
}

type ChatMessage struct {
	Role       MessageRole       `json:"role"`
	Content    string            `json:"content"`
	Images     []ImageAttachment `json:"images,omitempty"`
	ToolCalls  []ToolInvocation  `json:"tool_calls,omitempty"`
	ToolCallID string            `json:"tool_call_id,omitempty"`
	ToolName   string            `json:"tool_name,omitempty"`
}

type ToolCallTrace struct {
	ToolName     string         `json:"tool_name"`
	ToolTitle    string         `json:"tool_title,omitempty"`
	ToolCategory string         `json:"tool_category,omitempty"`
	Arguments    map[string]any `json:"arguments,omitempty"`
	Summary      string         `json:"summary,omitempty"`
	Status       string         `json:"status"` // running | ok | error | pending_approval
}

// PlanStep represents a single planned step in Plan-and-Execute mode.
type PlanStep struct {
	ID     string `json:"id"`
	Title  string `json:"title"`
	Status string `json:"status"` // pending | in_progress | done | failed
	Note   string `json:"note,omitempty"`
}

// Session represents a persistent conversation owned by a tenant user.
type Session struct {
	ID            string     `json:"id"`
	TenantID      string     `json:"tenant_id"`
	UserID        string     `json:"user_id"`
	Title         string     `json:"title"`
	ModelID       string     `json:"model_id,omitempty"`
	ExecutionMode string     `json:"execution_mode"` // plan | direct
	Status        string     `json:"status"`         // idle | running | awaiting_approval | failed
	Plan          []PlanStep `json:"plan,omitempty"`
	LastError     string     `json:"last_error,omitempty"`
	MessageCount  int        `json:"message_count,omitempty"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// SessionMessage is one persisted turn (user or assistant) rendered in the UI.
type SessionMessage struct {
	ID             string            `json:"id"`
	SessionID      string            `json:"session_id"`
	TenantID       string            `json:"tenant_id"`
	Seq            int               `json:"seq"`
	Role           MessageRole       `json:"role"`
	Content        string            `json:"content"`
	Reasoning      string            `json:"reasoning,omitempty"`
	ModelName      string            `json:"model_name,omitempty"`
	FallbackUsed   bool              `json:"fallback_used,omitempty"`
	Status         string            `json:"status"` // streaming | done | error | cancelled
	Images         []ImageAttachment `json:"images,omitempty"`
	Files          []FileAttachment  `json:"files,omitempty"`
	ToolCalls      []ToolCallTrace   `json:"tool_calls,omitempty"`
	PendingActions []PendingAction   `json:"pending_actions,omitempty"`
	Plan           []PlanStep        `json:"plan,omitempty"`
	CreatedAt      time.Time         `json:"created_at"`
	UpdatedAt      time.Time         `json:"updated_at"`
}

// SessionRepository persists Agent sessions, messages, and pending approval actions.
type SessionRepository interface {
	ListSessions(ctx context.Context, tenantID, userID string, limit int) ([]Session, error)
	GetSession(ctx context.Context, tenantID, userID, sessionID string) (*Session, error)
	CreateSession(ctx context.Context, sess *Session) error
	UpdateSession(ctx context.Context, sess *Session) error
	ClaimSessionRun(ctx context.Context, tenantID, sessionID string) (bool, error)
	RecoverStaleRuns(ctx context.Context) (int64, error)
	DeleteSession(ctx context.Context, tenantID, userID, sessionID string) error

	ListMessages(ctx context.Context, tenantID, sessionID string) ([]SessionMessage, error)
	NextMessageSeq(ctx context.Context, sessionID string) (int, error)
	CreateMessage(ctx context.Context, msg *SessionMessage) error
	UpdateMessage(ctx context.Context, msg *SessionMessage) error

	CreatePendingAction(ctx context.Context, act *PendingAction) error
	GetPendingAction(ctx context.Context, tenantID, actionID string) (*PendingAction, error)
	UpdatePendingAction(ctx context.Context, act *PendingAction) error
	ClaimPendingAction(ctx context.Context, tenantID, actionID string) (bool, error)
	ListPendingActionsBySession(ctx context.Context, tenantID, sessionID string) ([]PendingAction, error)
}

type ActionStatus string

const (
	ActionPending   ActionStatus = "pending"
	ActionExecuting ActionStatus = "executing"
	ActionApproved  ActionStatus = "approved"
	ActionRejected  ActionStatus = "rejected"
)

type PendingAction struct {
	ID          string         `json:"id"`
	TenantID    string         `json:"-"`
	UserID      string         `json:"-"`
	SessionID   string         `json:"session_id,omitempty"`
	MessageID   string         `json:"message_id,omitempty"`
	ToolName    string         `json:"tool_name"`
	Title       string         `json:"title"`
	Description string         `json:"description"`
	Arguments   map[string]any `json:"arguments"`
	Status      ActionStatus   `json:"status"`
	Result      string         `json:"result,omitempty"`
	CreatedAt   time.Time      `json:"created_at"`
}

// ModelProfileRepository persists tenant AI providers and their model configurations.
type ModelProfileRepository interface {
	ListProviders(ctx context.Context, tenantID string) ([]ModelProvider, error)
	GetProviderByID(ctx context.Context, tenantID, id string) (*ModelProvider, error)
	GetProviderByCode(ctx context.Context, tenantID, code string) (*ModelProvider, error)
	CreateProvider(ctx context.Context, provider *ModelProvider) error
	UpdateProvider(ctx context.Context, provider *ModelProvider, updateAPIKey bool) error
	DeleteProvider(ctx context.Context, tenantID, id string) error

	List(ctx context.Context, tenantID string) ([]ModelProfile, error)
	GetByID(ctx context.Context, tenantID, id string) (*ModelProfile, error)
	GetByCode(ctx context.Context, tenantID, code string) (*ModelProfile, error)
	Create(ctx context.Context, profile *ModelProfile) error
	Update(ctx context.Context, profile *ModelProfile, updateAPIKey bool) error
	Delete(ctx context.Context, tenantID, id string) error
}

// StreamChunk represents one incremental token chunk from a streaming chat model.
type StreamChunk struct {
	ReasoningDelta string
	ContentDelta   string
}

// ModelInvoker executes chat completion calls against a concrete ModelProfile.
type ModelInvoker interface {
	Generate(ctx context.Context, profile ModelProfile, messages []ChatMessage, tools []ToolDef) (ChatMessage, error)
	TestConnection(ctx context.Context, profile ModelProfile) (reply string, latencyMs int64, err error)
}

// StreamingModelInvoker is an optional extension of ModelInvoker that streams
// reasoning and content deltas incrementally while concatenating tool calls.
type StreamingModelInvoker interface {
	ModelInvoker
	GenerateStream(ctx context.Context, profile ModelProfile, messages []ChatMessage, tools []ToolDef, onChunk func(StreamChunk)) (ChatMessage, error)
}
