package application

import (
	"context"
	"encoding/json"
	"fmt"
	"log/slog"
	"regexp"
	"sort"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	authzdomain "github.com/zhoujian/go-react-admin/server/internal/modules/authz/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/events"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

type PermissionChecker interface {
	Check(ctx context.Context, p principal.Principal, action string, res authzdomain.ResourceRef) (authzdomain.Decision, error)
}

type AuditRecorder func(ctx context.Context, p principal.Principal, action, resourceType, resourceID string, detail map[string]any)

type Status struct {
	Provider      string                      `json:"provider"`
	Model         string                      `json:"model"`
	ActiveModel   *domain.PublicModelSummary  `json:"active_model,omitempty"`
	Models        []domain.PublicModelSummary `json:"models"`
	FallbackCount int                         `json:"fallback_count"`
	LLMConfigured bool                        `json:"llm_configured"`
	Tools         []domain.ToolSummary        `json:"tools"`
}

type ChatInput struct {
	SessionID     string                   `json:"session_id"`
	ModelID       string                   `json:"model_id,omitempty"`
	ExecutionMode string                   `json:"execution_mode,omitempty"` // plan | direct
	Message       string                   `json:"message"`
	Images        []domain.ImageAttachment `json:"images,omitempty"`
	Files         []domain.FileAttachment  `json:"files,omitempty"`
	Context       map[string]any           `json:"context,omitempty"`
}

type ChatResult struct {
	SessionID      string                  `json:"session_id"`
	Reply          string                  `json:"reply"`
	EngineMode     string                  `json:"engine_mode"` // llm_routed | builtin_tools
	ActiveModel    string                  `json:"active_model,omitempty"`
	ActiveModelID  string                  `json:"active_model_id,omitempty"`
	FallbackUsed   bool                    `json:"fallback_used,omitempty"`
	RouteAttempts  []domain.ModelAttempt   `json:"route_attempts,omitempty"`
	ToolCalls      []domain.ToolCallTrace  `json:"tool_calls,omitempty"`
	PendingActions []*domain.PendingAction `json:"pending_actions,omitempty"`
	Plan           []domain.PlanStep       `json:"plan,omitempty"`
}

// StreamEvent is emitted over SSE during ChatStream and background session streaming.
type StreamEvent struct {
	Type          string                  `json:"type"` // session | meta | reasoning | content | plan_update | tool_start | tool_end | pending_action | done | error
	SessionID     string                  `json:"session_id,omitempty"`
	MessageID     string                  `json:"message_id,omitempty"`
	Title         string                  `json:"title,omitempty"`
	ExecutionMode string                  `json:"execution_mode,omitempty"`
	Model         string                  `json:"model,omitempty"`
	FallbackUsed  bool                    `json:"fallback_used,omitempty"`
	Delta         string                  `json:"delta,omitempty"`
	ToolName      string                  `json:"tool_name,omitempty"`
	ToolTitle     string                  `json:"tool_title,omitempty"`
	ToolCategory  string                  `json:"tool_category,omitempty"`
	ToolCall      *domain.ToolCallTrace   `json:"tool_call,omitempty"`
	PendingAction *domain.PendingAction   `json:"pending_action,omitempty"`
	Plan          []domain.PlanStep       `json:"plan,omitempty"`
	Result        *ChatResult             `json:"result,omitempty"`
	Message       string                  `json:"message,omitempty"`
}

type ActionResult struct {
	Action                domain.PendingAction `json:"action"`
	Message               string               `json:"message"`
	Continued             bool                 `json:"continued,omitempty"`
	SessionID             string               `json:"session_id,omitempty"`
	ContinuationMessageID string               `json:"continuation_message_id,omitempty"`
}

type SaveProviderInput struct {
	Code           string `json:"code"`
	Name           string `json:"name"`
	Description    string `json:"description"`
	Protocol       string `json:"protocol"`
	BaseURL        string `json:"base_url"`
	APIKey         string `json:"api_key"`
	ByAzure        bool   `json:"by_azure"`
	APIVersion     string `json:"api_version"`
	TimeoutSeconds *int   `json:"timeout_seconds"`
	Enabled        *bool  `json:"enabled"`
}

type SaveModelProfileInput struct {
	ProviderID          string         `json:"provider_id"`
	Code                string         `json:"code"`
	Name                string         `json:"name"`
	Description         string         `json:"description"`
	Provider            string         `json:"provider"`
	BaseURL             string         `json:"base_url"`
	APIKey              string         `json:"api_key"`
	Model               string         `json:"model"`
	ByAzure             bool           `json:"by_azure"`
	APIVersion          string         `json:"api_version"`
	Enabled             *bool          `json:"enabled"`
	IsDefault           bool           `json:"is_default"`
	Priority            *int           `json:"priority"`
	FallbackIDs         []string       `json:"fallback_ids"`
	ContextWindow       *int           `json:"context_window"`
	MaxInputTokens      *int           `json:"max_input_tokens"`
	MaxHistoryMessages  *int           `json:"max_history_messages"`
	MaxTokens           *int           `json:"max_tokens"`
	MaxCompletionTokens *int           `json:"max_completion_tokens"`
	Temperature         *float32       `json:"temperature"`
	TopP                *float32       `json:"top_p"`
	PresencePenalty     *float32       `json:"presence_penalty"`
	FrequencyPenalty    *float32       `json:"frequency_penalty"`
	Seed                *int           `json:"seed"`
	TimeoutSeconds      *int           `json:"timeout_seconds"`
	ReasoningEffort     string         `json:"reasoning_effort"`
	StopSequences       []string       `json:"stop_sequences"`
	ExtraFields         map[string]any `json:"extra_fields"`
	SupportsVision      bool           `json:"supports_vision"`
	SupportsTools       *bool          `json:"supports_tools"`
	SupportsReasoning   bool           `json:"supports_reasoning"`
	ImageDetail         string         `json:"image_detail"`
}

type TestModelResult struct {
	OK        bool   `json:"ok"`
	LatencyMs int64  `json:"latency_ms"`
	Reply     string `json:"reply,omitempty"`
	Error     string `json:"error,omitempty"`
}

type sessionState struct {
	TenantID    string
	UserID      string
	Messages    []domain.ChatMessage
	LoadedPacks []string
	Updated     time.Time
}

type Service struct {
	registry     *domain.ToolRegistry
	repo         domain.ModelProfileRepository
	toolPolicies domain.ToolPolicyRepository
	sessionRepo  domain.SessionRepository
	invoker      domain.ModelInvoker
	discoverer   domain.ModelDiscoverer
	authz        PermissionChecker
	audit        AuditRecorder
	bus          events.Bus
	maxSteps     int

	mu       sync.Mutex
	sessions map[string]*sessionState
	actions  map[string]*domain.PendingAction
	runs     map[string]*activeRun
}

func (s *Service) SetToolPolicyRepository(repo domain.ToolPolicyRepository) {
	s.toolPolicies = repo
}

func (s *Service) SetSessionRepository(repo domain.SessionRepository) {
	s.sessionRepo = repo
}

func (s *Service) SetEventBus(bus events.Bus) {
	s.bus = bus
	if bus != nil {
		bus.Subscribe("agent.run.cancel", func(_ context.Context, evt events.Event) error {
			var p struct {
				SessionID string `json:"session_id"`
			}
			if err := json.Unmarshal(evt.Payload, &p); err != nil || p.SessionID == "" {
				return nil
			}
			s.cancelLocalRun(p.SessionID)
			return nil
		})
	}
}

func (s *Service) RecoverStaleRuns(ctx context.Context) (int64, error) {
	if s.sessionRepo == nil {
		return 0, nil
	}
	return s.sessionRepo.RecoverStaleRuns(ctx)
}

func (s *Service) SetModelDiscoverer(d domain.ModelDiscoverer) {
	s.discoverer = d
}

func (s *Service) DiscoverModels(ctx context.Context, p principal.Principal, req domain.DiscoverModelsRequest) (*domain.DiscoverModelsResult, error) {
	if s.discoverer == nil {
		return nil, apperr.Internal("model discovery service unavailable", nil)
	}
	protocol := strings.TrimSpace(req.Protocol)
	baseURL := strings.TrimSpace(req.BaseURL)
	apiKey := strings.TrimSpace(req.APIKey)
	apiVersion := strings.TrimSpace(req.APIVersion)
	byAzure := req.ByAzure

	if pid := strings.TrimSpace(req.ProviderID); pid != "" && s.repo != nil {
		existing, err := s.repo.GetProviderByID(ctx, p.EffectiveTenant(), pid)
		if err != nil {
			return nil, err
		}
		if existing == nil {
			return nil, apperr.NotFound("未找到对应的模型供应商")
		}
		if protocol == "" {
			protocol = existing.Protocol
		}
		if baseURL == "" {
			baseURL = existing.BaseURL
		}
		if apiKey == "" {
			apiKey = existing.APIKey
		}
		if apiVersion == "" {
			apiVersion = existing.APIVersion
		}
		if !byAzure {
			byAzure = existing.ByAzure
		}
	}

	if protocol == "" {
		protocol = "openai_compatible"
	}
	res, err := s.discoverer.DiscoverModels(ctx, protocol, baseURL, apiKey, apiVersion, byAzure)
	if err != nil {
		return nil, apperr.BadRequest(err.Error())
	}
	return res, nil
}

func NewService(
	registry *domain.ToolRegistry,
	repo domain.ModelProfileRepository,
	invoker domain.ModelInvoker,
	authz PermissionChecker,
	maxSteps int,
) *Service {
	if maxSteps <= 0 {
		maxSteps = 8
	}
	return &Service{
		registry: registry,
		repo:     repo,
		invoker:  invoker,
		authz:    authz,
		maxSteps: maxSteps,
		sessions: make(map[string]*sessionState),
		actions:  make(map[string]*domain.PendingAction),
		runs:     make(map[string]*activeRun),
	}
}

func (s *Service) SetAuditRecorder(fn AuditRecorder) {
	s.audit = fn
}

func (s *Service) Registry() *domain.ToolRegistry {
	return s.registry
}

var profileCodeRe = regexp.MustCompile(`^[a-z0-9][a-z0-9_-]{1,63}$`)

// ---------- Provider Management (1 Provider -> N Models) ----------

func (s *Service) ListProviders(ctx context.Context, p principal.Principal) ([]domain.ModelProvider, error) {
	if s.repo == nil {
		return []domain.ModelProvider{}, nil
	}
	tid := p.EffectiveTenant()
	providers, err := s.repo.ListProviders(ctx, tid)
	if err != nil {
		return nil, err
	}
	models, err := s.repo.List(ctx, tid)
	if err != nil {
		return nil, err
	}
	byProvider := make(map[string][]domain.ModelProfile, len(providers))
	for _, m := range models {
		byProvider[m.ProviderID] = append(byProvider[m.ProviderID], m)
	}
	for i := range providers {
		if list, ok := byProvider[providers[i].ID]; ok {
			providers[i].Models = list
		} else {
			providers[i].Models = []domain.ModelProfile{}
		}
	}
	return providers, nil
}

func (s *Service) CreateProvider(ctx context.Context, p principal.Principal, in SaveProviderInput) (*domain.ModelProvider, error) {
	if s.repo == nil {
		return nil, apperr.Internal("provider repository unavailable", nil)
	}
	tid := p.EffectiveTenant()
	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !profileCodeRe.MatchString(code) {
		return nil, apperr.Validation("供应商标识须为 2–64 位小写字母、数字、中划线或下划线")
	}
	if existing, err := s.repo.GetProviderByCode(ctx, tid, code); err != nil {
		return nil, err
	} else if existing != nil {
		return nil, apperr.Conflict("该供应商标识已存在，请更换")
	}

	prov, err := buildProviderFromInput(uuid.NewString(), tid, code, in, nil)
	if err != nil {
		return nil, err
	}
	if strings.TrimSpace(prov.APIKey) == "" {
		return nil, apperr.Validation("新增模型供应商必须填写 API Key")
	}

	if err := s.repo.CreateProvider(ctx, prov); err != nil {
		return nil, err
	}
	created, err := s.repo.GetProviderByID(ctx, tid, prov.ID)
	if err != nil {
		return nil, err
	}
	if created != nil {
		created.Models = []domain.ModelProfile{}
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:provider:create", "agent.model", prov.ID, map[string]any{
			"code": prov.Code, "name": prov.Name, "protocol": prov.Protocol,
		})
	}
	return created, nil
}

func (s *Service) UpdateProvider(ctx context.Context, p principal.Principal, id string, in SaveProviderInput) (*domain.ModelProvider, error) {
	if s.repo == nil {
		return nil, apperr.Internal("provider repository unavailable", nil)
	}
	tid := p.EffectiveTenant()
	existing, err := s.repo.GetProviderByID(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, apperr.NotFound("未找到对应的模型供应商")
	}

	prov, err := buildProviderFromInput(existing.ID, tid, existing.Code, in, existing)
	if err != nil {
		return nil, err
	}
	updateKey := strings.TrimSpace(in.APIKey) != ""
	if !updateKey {
		prov.APIKey = existing.APIKey
		prov.APIKeyMask = existing.APIKeyMask
		prov.HasAPIKey = existing.HasAPIKey
	}

	if err := s.repo.UpdateProvider(ctx, prov, updateKey); err != nil {
		return nil, err
	}
	updated, err := s.repo.GetProviderByID(ctx, tid, prov.ID)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:provider:update", "agent.model", prov.ID, map[string]any{
			"code": prov.Code, "name": prov.Name, "enabled": prov.Enabled,
		})
	}
	return updated, nil
}

func (s *Service) DeleteProvider(ctx context.Context, p principal.Principal, id string) error {
	if s.repo == nil {
		return apperr.Internal("provider repository unavailable", nil)
	}
	tid := p.EffectiveTenant()
	existing, err := s.repo.GetProviderByID(ctx, tid, id)
	if err != nil {
		return err
	}
	if existing == nil {
		return apperr.NotFound("未找到对应的模型供应商")
	}
	if err := s.repo.DeleteProvider(ctx, tid, id); err != nil {
		return err
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:provider:delete", "agent.model", id, map[string]any{
			"code": existing.Code, "name": existing.Name,
		})
	}
	return nil
}

func buildProviderFromInput(
	id, tenantID, code string,
	in SaveProviderInput,
	existing *domain.ModelProvider,
) (*domain.ModelProvider, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		name = code
	}
	protocol := strings.ToLower(strings.TrimSpace(in.Protocol))
	if protocol == "" {
		protocol = "openai_compatible"
	}
	switch protocol {
	case "openai", "openai_compatible", "azure_openai":
	default:
		return nil, apperr.Validation("不支持的协议类型，可选：openai / openai_compatible / azure_openai")
	}

	isAzure := in.ByAzure || protocol == "azure_openai"
	normalizedBase := domain.NormalizeBaseURL(in.BaseURL, isAzure)

	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	} else if existing != nil {
		enabled = existing.Enabled
	}

	timeoutSec := 60
	if in.TimeoutSeconds != nil && *in.TimeoutSeconds > 0 {
		timeoutSec = *in.TimeoutSeconds
	} else if existing != nil && existing.TimeoutSeconds > 0 {
		timeoutSec = existing.TimeoutSeconds
	}
	if timeoutSec > 600 {
		timeoutSec = 600
	}

	now := time.Now().UTC()
	createdAt := now
	if existing != nil {
		createdAt = existing.CreatedAt
	}

	return &domain.ModelProvider{
		ID:             id,
		TenantID:       tenantID,
		Code:           code,
		Name:           name,
		Description:    strings.TrimSpace(in.Description),
		Protocol:       protocol,
		BaseURL:        normalizedBase,
		APIKey:         strings.TrimSpace(in.APIKey),
		ByAzure:        isAzure,
		APIVersion:     strings.TrimSpace(in.APIVersion),
		TimeoutSeconds: timeoutSec,
		Enabled:        enabled,
		CreatedAt:      createdAt,
		UpdatedAt:      now,
	}, nil
}

// ---------- Model Management (Belongs to a ModelProvider) ----------

func (s *Service) ListModelProfiles(ctx context.Context, p principal.Principal) ([]domain.ModelProfile, error) {
	if s.repo == nil {
		return []domain.ModelProfile{}, nil
	}
	return s.repo.List(ctx, p.EffectiveTenant())
}

func (s *Service) CreateModelProfile(ctx context.Context, p principal.Principal, in SaveModelProfileInput) (*domain.ModelProfile, error) {
	if s.repo == nil {
		return nil, apperr.Internal("model profile repository unavailable", nil)
	}
	tid := p.EffectiveTenant()
	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !profileCodeRe.MatchString(code) {
		return nil, apperr.Validation("模型标识须为 2–64 位小写字母、数字、中划线或下划线")
	}
	if existing, err := s.repo.GetByCode(ctx, tid, code); err != nil {
		return nil, err
	} else if existing != nil {
		return nil, apperr.Conflict("该模型标识已存在，请更换")
	}

	var parentProvider *domain.ModelProvider
	if pid := strings.TrimSpace(in.ProviderID); pid != "" {
		var err error
		parentProvider, err = s.repo.GetProviderByID(ctx, tid, pid)
		if err != nil {
			return nil, err
		}
		if parentProvider == nil {
			return nil, apperr.NotFound("所属模型供应商不存在")
		}
	}

	profile, err := buildProfileFromInput(uuid.NewString(), tid, code, in, parentProvider, nil)
	if err != nil {
		return nil, err
	}
	if parentProvider == nil && strings.TrimSpace(profile.APIKey) == "" {
		return nil, apperr.Validation("请选择所属模型供应商")
	}

	existingList, err := s.repo.List(ctx, tid)
	if err == nil && len(existingList) == 0 && profile.Enabled {
		profile.IsDefault = true
	}

	if err := s.repo.Create(ctx, profile); err != nil {
		return nil, err
	}
	created, err := s.repo.GetByID(ctx, tid, profile.ID)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:model:create", "agent.model", profile.ID, map[string]any{
			"code": profile.Code, "name": profile.Name, "model": profile.Model, "provider_id": profile.ProviderID,
		})
	}
	return created, nil
}

func (s *Service) UpdateModelProfile(ctx context.Context, p principal.Principal, id string, in SaveModelProfileInput) (*domain.ModelProfile, error) {
	if s.repo == nil {
		return nil, apperr.Internal("model profile repository unavailable", nil)
	}
	tid := p.EffectiveTenant()
	existing, err := s.repo.GetByID(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if existing == nil {
		return nil, apperr.NotFound("未找到对应的模型配置")
	}

	pid := strings.TrimSpace(in.ProviderID)
	if pid == "" {
		pid = existing.ProviderID
	}
	var parentProvider *domain.ModelProvider
	if pid != "" {
		parentProvider, err = s.repo.GetProviderByID(ctx, tid, pid)
		if err != nil {
			return nil, err
		}
		if parentProvider == nil {
			return nil, apperr.NotFound("所属模型供应商不存在")
		}
	}

	profile, err := buildProfileFromInput(existing.ID, tid, existing.Code, in, parentProvider, existing)
	if err != nil {
		return nil, err
	}
	updateKey := parentProvider == nil && strings.TrimSpace(in.APIKey) != ""
	if !updateKey && parentProvider == nil {
		profile.APIKey = existing.APIKey
		profile.APIKeyMask = existing.APIKeyMask
		profile.HasAPIKey = existing.HasAPIKey
	}

	if err := s.repo.Update(ctx, profile, updateKey); err != nil {
		return nil, err
	}
	updated, err := s.repo.GetByID(ctx, tid, profile.ID)
	if err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:model:update", "agent.model", profile.ID, map[string]any{
			"code": profile.Code, "name": profile.Name, "model": profile.Model, "enabled": profile.Enabled, "is_default": profile.IsDefault,
		})
	}
	return updated, nil
}

func (s *Service) DeleteModelProfile(ctx context.Context, p principal.Principal, id string) error {
	if s.repo == nil {
		return apperr.Internal("model profile repository unavailable", nil)
	}
	tid := p.EffectiveTenant()
	existing, err := s.repo.GetByID(ctx, tid, id)
	if err != nil {
		return err
	}
	if existing == nil {
		return apperr.NotFound("未找到对应的模型配置")
	}
	if err := s.repo.Delete(ctx, tid, id); err != nil {
		return err
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:model:delete", "agent.model", id, map[string]any{
			"code": existing.Code, "name": existing.Name,
		})
	}
	return nil
}

func (s *Service) TestModelProfile(ctx context.Context, p principal.Principal, id string) (*TestModelResult, error) {
	if s.repo == nil || s.invoker == nil {
		return nil, apperr.Internal("agent model runtime unavailable", nil)
	}
	profile, err := s.repo.GetByID(ctx, p.EffectiveTenant(), id)
	if err != nil {
		return nil, err
	}
	if profile == nil {
		return nil, apperr.NotFound("未找到对应的模型配置")
	}
	if strings.TrimSpace(profile.APIKey) == "" {
		return &TestModelResult{OK: false, Error: "所属供应商尚未配置有效的 API Key"}, nil
	}
	reply, latency, testErr := s.invoker.TestConnection(ctx, *profile)
	if testErr != nil {
		return &TestModelResult{
			OK:        false,
			LatencyMs: latency,
			Error:     testErr.Error(),
		}, nil
	}
	return &TestModelResult{
		OK:        true,
		LatencyMs: latency,
		Reply:     truncateRunes(reply, 120),
	}, nil
}

func buildProfileFromInput(
	id, tenantID, code string,
	in SaveModelProfileInput,
	parent *domain.ModelProvider,
	existing *domain.ModelProfile,
) (*domain.ModelProfile, error) {
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("模型名称不能为空")
	}
	modelID := strings.TrimSpace(in.Model)
	if modelID == "" {
		return nil, apperr.Validation("模型 ID 不能为空")
	}

	providerID := ""
	protocol := strings.ToLower(strings.TrimSpace(in.Provider))
	baseURL := strings.TrimRight(strings.TrimSpace(in.BaseURL), "/")
	apiKey := strings.TrimSpace(in.APIKey)
	byAzure := in.ByAzure
	apiVersion := strings.TrimSpace(in.APIVersion)
	defaultTimeout := 60

	if parent != nil {
		providerID = parent.ID
		protocol = parent.Protocol
		baseURL = parent.BaseURL
		apiKey = parent.APIKey
		byAzure = parent.ByAzure
		apiVersion = parent.APIVersion
		if parent.TimeoutSeconds > 0 {
			defaultTimeout = parent.TimeoutSeconds
		}
	} else {
		if protocol == "" {
			protocol = "openai_compatible"
		}
		switch protocol {
		case "openai", "openai_compatible", "azure_openai":
		default:
			return nil, apperr.Validation("不支持的协议类型")
		}
		byAzure = byAzure || protocol == "azure_openai"
	}

	enabled := true
	if in.Enabled != nil {
		enabled = *in.Enabled
	} else if existing != nil {
		enabled = existing.Enabled
	}

	priority := 100
	if in.Priority != nil {
		priority = *in.Priority
	} else if existing != nil {
		priority = existing.Priority
	}
	if priority < 0 {
		priority = 0
	}

	ctxWindow := 128000
	if in.ContextWindow != nil && *in.ContextWindow > 0 {
		ctxWindow = *in.ContextWindow
	} else if existing != nil && existing.ContextWindow > 0 {
		ctxWindow = existing.ContextWindow
	}

	maxHist := 24
	if in.MaxHistoryMessages != nil && *in.MaxHistoryMessages > 0 {
		maxHist = *in.MaxHistoryMessages
	} else if existing != nil && existing.MaxHistoryMessages > 0 {
		maxHist = existing.MaxHistoryMessages
	}
	if maxHist > 200 {
		maxHist = 200
	}

	timeoutSec := defaultTimeout
	if in.TimeoutSeconds != nil && *in.TimeoutSeconds > 0 {
		timeoutSec = *in.TimeoutSeconds
	} else if existing != nil && existing.TimeoutSeconds > 0 {
		timeoutSec = existing.TimeoutSeconds
	}
	if timeoutSec > 600 {
		timeoutSec = 600
	}

	supportsTools := true
	if in.SupportsTools != nil {
		supportsTools = *in.SupportsTools
	} else if existing != nil {
		supportsTools = existing.SupportsTools
	}

	if in.Temperature != nil && (*in.Temperature < 0 || *in.Temperature > 2) {
		return nil, apperr.Validation("温度系数（Temperature）须在 0.0 ~ 2.0 之间")
	}
	if in.TopP != nil && (*in.TopP < 0 || *in.TopP > 1) {
		return nil, apperr.Validation("核采样（Top P）须在 0.0 ~ 1.0 之间")
	}
	if in.PresencePenalty != nil && (*in.PresencePenalty < -2 || *in.PresencePenalty > 2) {
		return nil, apperr.Validation("话题惩罚（Presence Penalty）须在 -2.0 ~ 2.0 之间")
	}
	if in.FrequencyPenalty != nil && (*in.FrequencyPenalty < -2 || *in.FrequencyPenalty > 2) {
		return nil, apperr.Validation("重复惩罚（Frequency Penalty）须在 -2.0 ~ 2.0 之间")
	}

	reasoning := strings.ToLower(strings.TrimSpace(in.ReasoningEffort))
	switch reasoning {
	case "", "low", "medium", "high":
	default:
		return nil, apperr.Validation("推理深度仅支持留空或 low / medium / high")
	}

	imgDetail := strings.ToLower(strings.TrimSpace(in.ImageDetail))
	switch imgDetail {
	case "", "auto":
		imgDetail = "auto"
	case "low", "high":
	default:
		return nil, apperr.Validation("图片解析精度仅支持 auto / low / high")
	}

	fallbacks := make([]string, 0, len(in.FallbackIDs))
	seen := map[string]bool{id: true}
	for _, fid := range in.FallbackIDs {
		fid = strings.TrimSpace(fid)
		if fid != "" && !seen[fid] {
			seen[fid] = true
			fallbacks = append(fallbacks, fid)
		}
	}

	stops := make([]string, 0, len(in.StopSequences))
	for _, s := range in.StopSequences {
		if s != "" {
			stops = append(stops, s)
		}
	}

	now := time.Now().UTC()
	createdAt := now
	if existing != nil {
		createdAt = existing.CreatedAt
	}

	return &domain.ModelProfile{
		ID:                  id,
		TenantID:            tenantID,
		ProviderID:          providerID,
		Code:                code,
		Name:                name,
		Description:         strings.TrimSpace(in.Description),
		Provider:            protocol,
		BaseURL:             baseURL,
		APIKey:              apiKey,
		Model:               modelID,
		ByAzure:             byAzure,
		APIVersion:          apiVersion,
		Enabled:             enabled,
		IsDefault:           in.IsDefault,
		Priority:            priority,
		FallbackIDs:         fallbacks,
		ContextWindow:       ctxWindow,
		MaxInputTokens:      in.MaxInputTokens,
		MaxHistoryMessages:  maxHist,
		MaxTokens:           in.MaxTokens,
		MaxCompletionTokens: in.MaxCompletionTokens,
		Temperature:         in.Temperature,
		TopP:                in.TopP,
		PresencePenalty:     in.PresencePenalty,
		FrequencyPenalty:    in.FrequencyPenalty,
		Seed:                in.Seed,
		TimeoutSeconds:      timeoutSec,
		ReasoningEffort:     reasoning,
		StopSequences:       stops,
		ExtraFields:         in.ExtraFields,
		SupportsVision:      in.SupportsVision,
		SupportsTools:       supportsTools,
		SupportsReasoning:   in.SupportsReasoning,
		ImageDetail:         imgDetail,
		CreatedAt:           createdAt,
		UpdatedAt:           now,
	}, nil
}

// ---------- Runtime Status & Fallback-Routed Chat Execution ----------

func (s *Service) Status(ctx context.Context, p principal.Principal) Status {
	visible := s.visibleTools(ctx, p)
	summaries := make([]domain.ToolSummary, 0, len(visible))
	for _, t := range visible {
		summaries = append(summaries, domain.ToolSummary{
			Name:        t.Name,
			Title:       t.Title,
			Description: t.Description,
			Category:    t.Category,
			RiskLevel:   t.RiskLevel,
			Parameters:  t.Parameters,
		})
	}

	enabled := s.enabledModels(ctx, p.EffectiveTenant())
	publicModels := make([]domain.PublicModelSummary, 0, len(enabled))
	for _, m := range enabled {
		publicModels = append(publicModels, m.ToPublicSummary())
	}

	st := Status{
		Provider:      "openai",
		Models:        publicModels,
		LLMConfigured: len(publicModels) > 0,
		Tools:         summaries,
	}
	if len(publicModels) > 0 {
		primary := publicModels[0]
		st.ActiveModel = &primary
		st.Provider = primary.Provider
		st.Model = primary.Model
		st.FallbackCount = len(publicModels) - 1
	}
	return st
}

func (s *Service) Chat(ctx context.Context, p principal.Principal, in ChatInput) (*ChatResult, error) {
	return s.ChatStream(ctx, p, in, nil)
}

func (s *Service) ChatStream(ctx context.Context, p principal.Principal, in ChatInput, emit func(StreamEvent)) (*ChatResult, error) {
	res, err := s.runAgentLoop(ctx, p, in, "", emit)
	if err == nil && emit != nil {
		emit(StreamEvent{Type: "done", SessionID: res.SessionID, Result: res})
	}
	return res, err
}

func (s *Service) runAgentLoop(ctx context.Context, p principal.Principal, in ChatInput, assistantMsgID string, emit func(StreamEvent)) (*ChatResult, error) {
	send := func(ev StreamEvent) {
		if emit != nil {
			emit(ev)
		}
	}

	msg := strings.TrimSpace(in.Message)
	if msg == "" && len(in.Images) == 0 && len(in.Files) == 0 {
		return nil, apperr.Validation("请输入对话内容或上传附件")
	}
	userContent := buildUserMessageWithFiles(msg, in.Files)

	sessionID := strings.TrimSpace(in.SessionID)
	if sessionID == "" {
		sessionID = uuid.NewString()
	}
	execMode := normalizeExecutionMode(in.ExecutionMode)

	allowedTools := s.visibleTools(ctx, p)
	toolMap := make(map[string]domain.ToolDef, len(allowedTools))
	for _, t := range allowedTools {
		toolMap[t.Name] = t
	}
	progressive := len(allowedTools) > progressiveThreshold

	enabled := s.enabledModels(ctx, p.EffectiveTenant())
	if len(enabled) == 0 || s.invoker == nil {
		if len(in.Images) > 0 {
			res := &ChatResult{
				SessionID:  sessionID,
				EngineMode: "builtin_tools",
				Reply:      "当前尚未在「系统运维 → AI 模型配置」中启用支持图片理解的大模型，请先添加模型供应商并开启视觉模型。",
			}
			send(StreamEvent{Type: "content", Delta: res.Reply})
			return res, nil
		}
		res, err := s.runBuiltinToolMode(ctx, p, sessionID, msg, toolMap)
		if err != nil {
			return nil, err
		}
		send(StreamEvent{Type: "content", Delta: res.Reply})
		return res, nil
	}

	candidates := buildCandidateChain(enabled, strings.TrimSpace(in.ModelID))
	requireVision := len(in.Images) > 0

	history, loadedPacks := s.loadSessionHistoryAndPacks(ctx, p, sessionID, allowedTools, progressive)
	// Prefix-cache optimal: append dynamic runtime context at the tail of the current user turn.
	history = append(history, domain.ChatMessage{
		Role:    domain.RoleUser,
		Content: appendDynamicRuntimeContext(userContent, p, execMode, in.Context, loadedPacks),
		Images:  in.Images,
	})

	var traces []domain.ToolCallTrace
	var pending []*domain.PendingAction
	var allAttempts []domain.ModelAttempt
	var planSteps []domain.PlanStep
	var finalReply string
	var usedProfile domain.ModelProfile
	fallbackUsed := false
	pausedForApproval := false

	for step := 0; step < s.maxSteps; step++ {
		llmTools := assembleActiveToolsWithPacks(allowedTools, execMode, progressive, loadedPacks, s.registry.Packs())
		assistantMsg, hit, attempts, usedFallback, err := s.generateWithFallback(
			ctx, candidates, history, llmTools, requireVision, emit, sessionID,
		)
		allAttempts = append(allAttempts, attempts...)
		if err != nil {
			return nil, err
		}
		usedProfile = hit
		if usedFallback {
			fallbackUsed = true
		}
		history = append(history, assistantMsg)

		if len(assistantMsg.ToolCalls) == 0 {
			finalReply = strings.TrimSpace(assistantMsg.Content)
			break
		}

		pausedForApproval = false
		for _, tc := range assistantMsg.ToolCalls {
			if tc.Name == loadToolPackName {
				reqPacks := parsePackIDs(tc.Arguments)
				var loaded, evicted, invalid []string
				loadedPacks, loaded, evicted, invalid = applyLoadPacks(loadedPacks, reqPacks, allowedTools)
				var msgParts []string
				if len(loaded) > 0 {
					var names []string
					for _, id := range loaded {
						names = append(names, fmt.Sprintf("%s(%s)", toolPackTitleWithPacks(id, s.registry.Packs()), id))
					}
					msgParts = append(msgParts, "已加载工具包："+strings.Join(names, "、"))
				}
				if len(evicted) > 0 {
					msgParts = append(msgParts, "已自动卸载最久未用包："+strings.Join(evicted, "、"))
				}
				if len(invalid) > 0 {
					msgParts = append(msgParts, "不可用或无权限的包："+strings.Join(invalid, "、"))
				}
				if len(msgParts) == 0 {
					msgParts = append(msgParts, "未指定有效工具包")
				}
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content:    strings.Join(msgParts, "；") + "。现在可直接调用已加载领域内的工具。",
				})
				continue
			}

			if tc.Name == unloadToolPackName {
				reqPacks := parsePackIDs(tc.Arguments)
				var removed []string
				loadedPacks, removed = applyUnloadPacks(loadedPacks, reqPacks)
				summary := "当前无需要卸载的工具包。"
				if len(removed) > 0 {
					summary = "已卸载工具包：" + strings.Join(removed, "、") + "，上下文空间已释放。"
				}
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content:    summary,
				})
				continue
			}

			if tc.Name == planToolName {
				parsed, parseErr := parsePlanSteps(tc.Arguments)
				if parseErr != nil {
					history = append(history, domain.ChatMessage{
						Role:       domain.RoleTool,
						ToolCallID: tc.ID,
						ToolName:   tc.Name,
						Content:    "ERROR: " + parseErr.Error(),
					})
					continue
				}
				planSteps = parsed
				send(StreamEvent{Type: "plan_update", Plan: planSteps})
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content:    fmt.Sprintf("已更新执行计划（共 %d 步），请按计划继续执行。", len(planSteps)),
				})
				continue
			}

			tool, ok := toolMap[tc.Name]
			toolTitle := tc.Name
			toolCategory := ""
			if ok {
				if tool.Title != "" {
					toolTitle = tool.Title
				}
				toolCategory = tool.Category
			}
			send(StreamEvent{
				Type:         "tool_start",
				ToolName:     tc.Name,
				ToolTitle:    toolTitle,
				ToolCategory: toolCategory,
			})
			if !ok {
				errText := fmt.Sprintf("工具 %q 未注册或当前账号无权限调用", tc.Name)
				tr := domain.ToolCallTrace{
					ToolName:     tc.Name,
					ToolTitle:    toolTitle,
					ToolCategory: toolCategory,
					Arguments:    tc.Arguments,
					Summary:      errText,
					Status:       "error",
				}
				traces = append(traces, tr)
				send(StreamEvent{Type: "tool_end", ToolCall: &tr})
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content:    errText,
				})
				continue
			}

			// Pre-execution / pre-confirmation deterministic validation gate:
			// Never create a confirmation card or execute a tool with missing
			// required fields or invalid enums. Return structured feedback to
			// the LLM so it asks the user for the missing information.
			if valErr := domain.ValidateArgsAgainstSpecs(tc.Arguments, tool.Parameters); valErr != nil {
				errMsg := valErr.Error()
				tr := domain.ToolCallTrace{
					ToolName:     tc.Name,
					ToolTitle:    toolTitle,
					ToolCategory: toolCategory,
					Arguments:    tc.Arguments,
					Summary:      errMsg,
					Status:       "error",
				}
				traces = append(traces, tr)
				send(StreamEvent{Type: "tool_end", ToolCall: &tr})
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content: fmt.Sprintf(
						"MISSING_OR_INVALID_ARGS: %s。严禁自行猜测或默认填充缺失参数，请直接用中文向用户清晰询问上述缺失项（如涉及组织、角色、台账模型等实体，可先调用只读查询工具列出候选项供用户选择）。",
						errMsg,
					),
				})
				continue
			}

			if tool.RiskLevel == domain.RiskConfirm && s.requiresConfirmation(ctx, p.EffectiveTenant(), tool) {
				act := s.createPendingAction(ctx, p, sessionID, assistantMsgID, tool, tc.Arguments)
				pending = append(pending, act)
				tr := domain.ToolCallTrace{
					ToolName:     tc.Name,
					ToolTitle:    toolTitle,
					ToolCategory: toolCategory,
					Arguments:    tc.Arguments,
					Summary:      "等待人工确认",
					Status:       "pending_approval",
				}
				traces = append(traces, tr)
				send(StreamEvent{Type: "tool_end", ToolCall: &tr})
				send(StreamEvent{Type: "pending_action", PendingAction: act})
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content:    fmt.Sprintf("PENDING_APPROVAL: action_id=%s，需用户在界面确认后才会执行。", act.ID),
				})
				pausedForApproval = true
				continue
			}

			out, execErr := tool.Execute(ctx, p, tc.Arguments)
			if execErr != nil {
				tr := domain.ToolCallTrace{
					ToolName:     tc.Name,
					ToolTitle:    toolTitle,
					ToolCategory: toolCategory,
					Arguments:    tc.Arguments,
					Summary:      execErr.Error(),
					Status:       "error",
				}
				traces = append(traces, tr)
				send(StreamEvent{Type: "tool_end", ToolCall: &tr})
				history = append(history, domain.ChatMessage{
					Role:       domain.RoleTool,
					ToolCallID: tc.ID,
					ToolName:   tc.Name,
					Content:    "ERROR: " + execErr.Error(),
				})
				continue
			}
			if tool.RiskLevel == domain.RiskConfirm && s.audit != nil {
				s.audit(ctx, p, "agent:tool:auto:"+tool.Name, "agent.action", tc.ID, map[string]any{
					"tool":          tool.Name,
					"arguments":     tc.Arguments,
					"auto_approved": true,
					"result":        truncateRunes(out, 300),
				})
			}
			tr := domain.ToolCallTrace{
				ToolName:     tc.Name,
				ToolTitle:    toolTitle,
				ToolCategory: toolCategory,
				Arguments:    tc.Arguments,
				Summary:      truncateRunes(out, 160),
				Status:       "ok",
			}
			traces = append(traces, tr)
			send(StreamEvent{Type: "tool_end", ToolCall: &tr})
			history = append(history, domain.ChatMessage{
				Role:       domain.RoleTool,
				ToolCallID: tc.ID,
				ToolName:   tc.Name,
				Content:    out,
			})
		}

		if pausedForApproval {
			finalReply = strings.TrimSpace(assistantMsg.Content)
			if finalReply == "" {
				finalReply = "已生成待确认操作卡片，请核对参数后点击「确认执行」。"
			}
			break
		}
	}

	// Guaranteed final synthesis: if the tool-calling loop hit maxSteps without
	// producing a final text answer, force one final tool-free synthesis turn so
	// the user always gets a structured Markdown report instead of a placeholder.
	if finalReply == "" && !pausedForApproval {
		synthHistory := append(append([]domain.ChatMessage(nil), history...), domain.ChatMessage{
			Role:    domain.RoleUser,
			Content: "你已完成全部数据查询，请停止继续调用工具，直接基于上方已获取的真实结果，用清晰、直观的 Markdown 格式（优先使用 Markdown 表格呈现数据与分布，配合核心结论要点）输出完整答复。",
		})
		synthMsg, hit, attempts, usedFallback, synthErr := s.generateWithFallback(
			ctx, candidates, synthHistory, nil, false, emit, sessionID,
		)
		allAttempts = append(allAttempts, attempts...)
		if synthErr == nil {
			usedProfile = hit
			if usedFallback {
				fallbackUsed = true
			}
			history = append(history, synthMsg)
			finalReply = strings.TrimSpace(synthMsg.Content)
		}
	}

	if finalReply == "" {
		if len(traces) > 0 {
			var b strings.Builder
			b.WriteString("### 查询结果汇总\n\n")
			for _, tr := range traces {
				if tr.Summary != "" {
					title := tr.ToolTitle
					if title == "" {
						title = tr.ToolName
					}
					fmt.Fprintf(&b, "- **%s**：%s\n", title, tr.Summary)
				}
			}
			finalReply = strings.TrimSpace(b.String())
		} else {
			finalReply = "已完成处理。"
		}
	}
	maxHist := usedProfile.MaxHistoryMessages
	if maxHist <= 0 {
		maxHist = 24
	}
	s.saveSessionWithPacks(p, sessionID, history, loadedPacks, maxHist)

	activeLabel := usedProfile.Name
	if usedProfile.ProviderName != "" {
		activeLabel = usedProfile.ProviderName + " · " + usedProfile.Name
	}

	return &ChatResult{
		SessionID:      sessionID,
		Reply:          finalReply,
		EngineMode:     "llm_routed",
		ActiveModel:    activeLabel,
		ActiveModelID:  usedProfile.ID,
		FallbackUsed:   fallbackUsed,
		RouteAttempts:  allAttempts,
		ToolCalls:      traces,
		PendingActions: pending,
		Plan:           planSteps,
	}, nil
}

func (s *Service) generateWithFallback(
	ctx context.Context,
	candidates []domain.ModelProfile,
	history []domain.ChatMessage,
	tools []domain.ToolDef,
	requireVision bool,
	emit func(StreamEvent),
	sessionID string,
) (domain.ChatMessage, domain.ModelProfile, []domain.ModelAttempt, bool, error) {
	var attempts []domain.ModelAttempt
	var lastErr error
	visionEligible := 0
	streamer, canStream := s.invoker.(domain.StreamingModelInvoker)

	for idx, cand := range candidates {
		if requireVision && !cand.SupportsVision {
			attempts = append(attempts, domain.ModelAttempt{
				ProfileID: cand.ID,
				Code:      cand.Code,
				Name:      cand.Name,
				Model:     cand.Model,
				Status:    "skipped",
				Error:     "模型未开启图片理解能力",
			})
			continue
		}
		visionEligible++

		trimmed := trimHistoryForModel(history, cand)
		start := time.Now()
		var resp domain.ChatMessage
		var err error

		if emit != nil && canStream {
			metaSent := false
			activeLabel := cand.Name
			if cand.ProviderName != "" {
				activeLabel = cand.ProviderName + " · " + cand.Name
			}
			resp, err = streamer.GenerateStream(ctx, cand, trimmed, tools, func(ch domain.StreamChunk) {
				if !metaSent {
					metaSent = true
					emit(StreamEvent{
						Type:         "meta",
						SessionID:    sessionID,
						Model:        activeLabel,
						FallbackUsed: idx > 0,
					})
				}
				if ch.ReasoningDelta != "" {
					emit(StreamEvent{Type: "reasoning", Delta: ch.ReasoningDelta})
				}
				if ch.ContentDelta != "" {
					emit(StreamEvent{Type: "content", Delta: ch.ContentDelta})
				}
			})
		} else {
			resp, err = s.invoker.Generate(ctx, cand, trimmed, tools)
			if err == nil && emit != nil {
				activeLabel := cand.Name
				if cand.ProviderName != "" {
					activeLabel = cand.ProviderName + " · " + cand.Name
				}
				emit(StreamEvent{
					Type:         "meta",
					SessionID:    sessionID,
					Model:        activeLabel,
					FallbackUsed: idx > 0,
				})
				if strings.TrimSpace(resp.Content) != "" {
					emit(StreamEvent{Type: "content", Delta: resp.Content})
				}
			}
		}
		latency := time.Since(start).Milliseconds()

		if err == nil {
			attempts = append(attempts, domain.ModelAttempt{
				ProfileID: cand.ID,
				Code:      cand.Code,
				Name:      cand.Name,
				Model:     cand.Model,
				Status:    "ok",
				LatencyMs: latency,
			})
			return resp, cand, attempts, idx > 0, nil
		}

		lastErr = err
		attempts = append(attempts, domain.ModelAttempt{
			ProfileID: cand.ID,
			Code:      cand.Code,
			Name:      cand.Name,
			Model:     cand.Model,
			Status:    "failed",
			LatencyMs: latency,
			Error:     truncateRunes(err.Error(), 200),
		})
	}

	if requireVision && visionEligible == 0 {
		return domain.ChatMessage{}, domain.ModelProfile{}, attempts, false,
			apperr.Validation("当前已启用的模型均未开启「图片理解」能力，请在「AI 模型配置」中为支持视觉的模型开启该开关。")
	}

	return domain.ChatMessage{}, domain.ModelProfile{}, attempts, false,
		apperr.Internal(formatModelFailureSummary(attempts, lastErr), lastErr)
}

func buildUserMessageWithFiles(msg string, files []domain.FileAttachment) string {
	if len(files) == 0 {
		return msg
	}
	var b strings.Builder
	if msg != "" {
		b.WriteString(msg)
		b.WriteString("\n\n")
	}
	for _, f := range files {
		name := strings.TrimSpace(f.Name)
		if name == "" {
			name = "未命名附件"
		}
		if strings.TrimSpace(f.Content) != "" {
			b.WriteString(fmt.Sprintf("--- 附件：%s ---\n", name))
			b.WriteString(truncateRunes(f.Content, 60000))
			b.WriteString("\n--- 附件结束 ---\n\n")
		} else {
			b.WriteString(fmt.Sprintf("[已附带文件：%s（%s，%d 字节，二进制格式暂未提取正文）]\n", name, f.MIMEType, f.Size))
		}
	}
	return strings.TrimSpace(b.String())
}

func formatModelFailureSummary(attempts []domain.ModelAttempt, lastErr error) string {
	raw := ""
	for i := len(attempts) - 1; i >= 0; i-- {
		if attempts[i].Status == "failed" && strings.TrimSpace(attempts[i].Error) != "" {
			raw = attempts[i].Error
			break
		}
	}
	if raw == "" && lastErr != nil {
		raw = lastErr.Error()
	}
	lower := strings.ToLower(raw)
	switch {
	case strings.Contains(lower, "insufficient") && strings.Contains(lower, "quota"):
		return "大模型调用失败：供应商账号额度不足（" + truncateRunes(raw, 160) + "）"
	case strings.Contains(lower, "401") || strings.Contains(lower, "invalid_api_key") || strings.Contains(lower, "unauthorized"):
		return "大模型调用失败：API Key 无效或已过期，请在「AI 模型配置」中检查供应商密钥。"
	case strings.Contains(lower, "429") || strings.Contains(lower, "rate limit"):
		return "大模型调用失败：触发供应商速率限制，请稍后重试或配置备用模型。"
	case strings.Contains(lower, "404") || strings.Contains(lower, "model_not_found") || strings.Contains(lower, "does not exist"):
		return "大模型调用失败：供应商未找到对应模型 ID，请检查模型配置。"
	case strings.Contains(lower, "timeout") || strings.Contains(lower, "deadline exceeded"):
		return "大模型调用超时，请检查网络连通性或适当增大超时时间。"
	case raw != "":
		return "大模型调用失败：" + truncateRunes(raw, 180)
	default:
		return "所有可用大模型均调用失败，请检查模型配置与网络连通性"
	}
}

func (s *Service) enabledModels(ctx context.Context, tenantID string) []domain.ModelProfile {
	if s.repo == nil {
		return nil
	}
	all, err := s.repo.List(ctx, tenantID)
	if err != nil {
		return nil
	}
	out := make([]domain.ModelProfile, 0, len(all))
	for _, m := range all {
		if m.Enabled && m.ProviderEnabled && strings.TrimSpace(m.APIKey) != "" && strings.TrimSpace(m.Model) != "" {
			out = append(out, m)
		}
	}
	sort.SliceStable(out, func(i, j int) bool {
		if out[i].IsDefault != out[j].IsDefault {
			return out[i].IsDefault
		}
		if out[i].Priority != out[j].Priority {
			return out[i].Priority < out[j].Priority
		}
		return out[i].CreatedAt.Before(out[j].CreatedAt)
	})
	return out
}

func buildCandidateChain(enabled []domain.ModelProfile, requestedID string) []domain.ModelProfile {
	if len(enabled) == 0 {
		return nil
	}
	byID := make(map[string]domain.ModelProfile, len(enabled))
	for _, m := range enabled {
		byID[m.ID] = m
	}

	var chain []domain.ModelProfile
	added := make(map[string]bool, len(enabled))
	appendModel := func(m domain.ModelProfile) {
		if !added[m.ID] {
			added[m.ID] = true
			chain = append(chain, m)
		}
	}

	var primary domain.ModelProfile
	hasPrimary := false
	if requestedID != "" {
		if m, ok := byID[requestedID]; ok {
			primary = m
			hasPrimary = true
		}
	}
	if !hasPrimary {
		primary = enabled[0]
		hasPrimary = true
	}

	if hasPrimary {
		appendModel(primary)
		for _, fid := range primary.FallbackIDs {
			if fb, ok := byID[fid]; ok {
				appendModel(fb)
			}
		}
	}
	for _, m := range enabled {
		appendModel(m)
	}
	return chain
}

func trimHistoryForModel(history []domain.ChatMessage, profile domain.ModelProfile) []domain.ChatMessage {
	if len(history) == 0 {
		return history
	}
	maxMsgs := profile.MaxHistoryMessages
	if maxMsgs <= 0 {
		maxMsgs = 24
	}
	trimmed := history
	if len(trimmed) > maxMsgs {
		out := make([]domain.ChatMessage, 0, maxMsgs)
		if trimmed[0].Role == domain.RoleSystem {
			out = append(out, trimmed[0])
			out = append(out, trimmed[len(trimmed)-(maxMsgs-1):]...)
		} else {
			out = append(out, trimmed[len(trimmed)-maxMsgs:]...)
		}
		trimmed = out
	}

	ctxWindow := profile.ContextWindow
	if profile.MaxInputTokens != nil && *profile.MaxInputTokens > 0 {
		ctxWindow = *profile.MaxInputTokens
	}
	if ctxWindow <= 0 {
		ctxWindow = 128000
	}
	charBudget := int(float64(ctxWindow) * 2.2)
	if charBudget < 4000 {
		charBudget = 4000
	}
	if estimateChars(trimmed) <= charBudget || len(trimmed) <= 2 {
		return trimmed
	}

	hasSys := trimmed[0].Role == domain.RoleSystem
	startIdx := 0
	if hasSys {
		startIdx = 1
	}
	kept := make([]domain.ChatMessage, 0, len(trimmed))
	used := 0
	if hasSys {
		used += len([]rune(trimmed[0].Content))
	}
	var tail []domain.ChatMessage
	for i := len(trimmed) - 1; i >= startIdx; i-- {
		cost := len([]rune(trimmed[i].Content)) + len(trimmed[i].Images)*500
		if len(tail) > 0 && used+cost > charBudget {
			break
		}
		tail = append(tail, trimmed[i])
		used += cost
	}
	if hasSys {
		kept = append(kept, trimmed[0])
	}
	for i := len(tail) - 1; i >= 0; i-- {
		kept = append(kept, tail[i])
	}
	return kept
}

func estimateChars(msgs []domain.ChatMessage) int {
	total := 0
	for _, m := range msgs {
		total += len([]rune(m.Content)) + len(m.Images)*500
	}
	return total
}

func (s *Service) ListToolPolicies(ctx context.Context, p principal.Principal) ([]domain.ToolPolicyView, error) {
	tools := s.registry.List()
	overrides := make(map[string]domain.ToolPolicy)
	if s.toolPolicies != nil {
		items, err := s.toolPolicies.ListToolPolicies(ctx, p.EffectiveTenant())
		if err != nil {
			return nil, err
		}
		for _, item := range items {
			overrides[item.ToolName] = item
		}
	}

	views := make([]domain.ToolPolicyView, 0, len(tools))
	for _, t := range tools {
		cat := t.Category
		if cat == "" {
			cat = "system"
		}
		requireConfirm := t.RiskLevel == domain.RiskConfirm
		isOverride := false
		var updatedBy string
		var updatedAt *time.Time
		if ov, ok := overrides[t.Name]; ok && t.RiskLevel == domain.RiskConfirm {
			requireConfirm = ov.RequireConfirm
			isOverride = !ov.RequireConfirm
			updatedBy = ov.UpdatedBy
			ts := ov.UpdatedAt
			updatedAt = &ts
		}
		views = append(views, domain.ToolPolicyView{
			Name:           t.Name,
			Title:          t.Title,
			Description:    t.Description,
			Category:       cat,
			RiskLevel:      t.RiskLevel,
			RequiredPerm:   t.RequiredPerm,
			RequireConfirm: requireConfirm,
			IsOverride:     isOverride,
			UpdatedBy:      updatedBy,
			UpdatedAt:      updatedAt,
		})
	}
	return views, nil
}

func (s *Service) UpdateToolPolicy(ctx context.Context, p principal.Principal, toolName string, requireConfirm bool) (*domain.ToolPolicyView, error) {
	tool, ok := s.registry.Get(strings.TrimSpace(toolName))
	if !ok {
		return nil, apperr.NotFound("未找到对应的工具定义")
	}
	if tool.RiskLevel != domain.RiskConfirm {
		return nil, apperr.Validation("查询类工具默认自动放行，无需配置人工确认策略")
	}
	if s.toolPolicies == nil {
		return nil, apperr.Internal("tool policy repository unavailable", nil)
	}
	now := time.Now().UTC()
	actor := p.DisplayName
	if actor == "" {
		actor = p.Username
	}
	policy := domain.ToolPolicy{
		TenantID:       p.EffectiveTenant(),
		ToolName:       tool.Name,
		RequireConfirm: requireConfirm,
		UpdatedBy:      actor,
		UpdatedAt:      now,
	}
	if err := s.toolPolicies.UpsertToolPolicy(ctx, policy); err != nil {
		return nil, err
	}
	if s.audit != nil {
		s.audit(ctx, p, "agent:tool_policy:update", "agent.model", tool.Name, map[string]any{
			"tool_name":       tool.Name,
			"require_confirm": requireConfirm,
		})
	}
	cat := tool.Category
	if cat == "" {
		cat = "system"
	}
	return &domain.ToolPolicyView{
		Name:           tool.Name,
		Title:          tool.Title,
		Description:    tool.Description,
		Category:       cat,
		RiskLevel:      tool.RiskLevel,
		RequiredPerm:   tool.RequiredPerm,
		RequireConfirm: requireConfirm,
		IsOverride:     !requireConfirm,
		UpdatedBy:      actor,
		UpdatedAt:      &now,
	}, nil
}

func (s *Service) requiresConfirmation(ctx context.Context, tenantID string, tool domain.ToolDef) bool {
	if tool.RiskLevel != domain.RiskConfirm {
		return false
	}
	if s.toolPolicies == nil {
		return true
	}
	items, err := s.toolPolicies.ListToolPolicies(ctx, tenantID)
	if err != nil {
		return true
	}
	for _, item := range items {
		if item.ToolName == tool.Name {
			return item.RequireConfirm
		}
	}
	return true
}

func (s *Service) ConfirmAction(ctx context.Context, p principal.Principal, actionID string) (*ActionResult, error) {
	act, err := s.getOwnedAction(ctx, p, actionID)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	if act.Status != domain.ActionPending {
		s.mu.Unlock()
		return nil, apperr.BadRequest("该操作已处理，无法重复确认")
	}
	act.Status = domain.ActionExecuting
	s.mu.Unlock()

	revertPending := func() {
		s.mu.Lock()
		if act.Status == domain.ActionExecuting {
			act.Status = domain.ActionPending
		}
		s.mu.Unlock()
	}

	tool, ok := s.registry.Get(act.ToolName)
	if !ok {
		revertPending()
		return nil, apperr.NotFound("工具不存在")
	}
	if !s.canUseTool(ctx, p, tool) {
		revertPending()
		return nil, apperr.Forbidden("当前账号无权执行该工具操作")
	}

	if s.sessionRepo != nil {
		claimed, claimErr := s.sessionRepo.ClaimPendingAction(ctx, p.EffectiveTenant(), actionID)
		if claimErr != nil {
			revertPending()
			return nil, claimErr
		}
		if !claimed {
			return nil, apperr.Conflict("该操作已处理或正在执行，无法重复确认")
		}
	}

	out, execErr := tool.Execute(ctx, p, act.Arguments)
	if execErr != nil {
		revertPending()
		if s.sessionRepo != nil {
			s.mu.Lock()
			reverted := *act
			s.mu.Unlock()
			if err := s.sessionRepo.UpdatePendingAction(ctx, &reverted); err != nil {
				slog.WarnContext(ctx, "failed to revert pending action status", "action_id", act.ID, "error", err)
			}
		}
		return nil, execErr
	}

	s.mu.Lock()
	act.Status = domain.ActionApproved
	act.Result = out
	copied := *act
	s.mu.Unlock()

	hasRemainingPending := false
	if s.sessionRepo != nil {
		if err := s.sessionRepo.UpdatePendingAction(ctx, &copied); err != nil {
			slog.WarnContext(ctx, "failed to update pending action status", "action_id", copied.ID, "error", err)
		}
		s.mu.Lock()
		delete(s.actions, actionID)
		s.mu.Unlock()
		s.syncMessageToolTraceAfterAction(ctx, p, copied, "ok", truncateRunes(out, 160))
		hasRemainingPending = s.syncSessionApprovalStatus(ctx, p, copied.SessionID)
	}

	if s.audit != nil {
		s.audit(ctx, p, "agent:tool:confirm:"+tool.Name, "agent.action", act.ID, map[string]any{
			"tool":      tool.Name,
			"arguments": act.Arguments,
			"result":    truncateRunes(out, 300),
		})
	}

	res := &ActionResult{
		Action:    copied,
		Message:   "已确认并执行完成",
		SessionID: copied.SessionID,
	}

	// Auto-continue the conversation once all pending actions in the session are resolved.
	if !hasRemainingPending && copied.SessionID != "" && len(s.enabledModels(ctx, p.EffectiveTenant())) > 0 {
		if contMsgID, err := s.startContinuationAfterAction(ctx, p, copied, tool.Title, out); err == nil && contMsgID != "" {
			res.Continued = true
			res.ContinuationMessageID = contMsgID
		}
	}

	return res, nil
}

func (s *Service) RejectAction(ctx context.Context, p principal.Principal, actionID string) (*ActionResult, error) {
	act, err := s.getOwnedAction(ctx, p, actionID)
	if err != nil {
		return nil, err
	}
	if act.Status != domain.ActionPending {
		return nil, apperr.BadRequest("该操作已处理")
	}

	s.mu.Lock()
	act.Status = domain.ActionRejected
	act.Result = "用户已取消执行"
	copied := *act
	s.mu.Unlock()

	if s.sessionRepo != nil {
		if err := s.sessionRepo.UpdatePendingAction(ctx, &copied); err != nil {
			slog.WarnContext(ctx, "failed to update pending action status", "action_id", copied.ID, "error", err)
		}
		s.mu.Lock()
		delete(s.actions, actionID)
		s.mu.Unlock()
		s.syncMessageToolTraceAfterAction(ctx, p, copied, "error", "用户已取消执行")
		s.syncSessionApprovalStatus(ctx, p, copied.SessionID)
	}

	if s.audit != nil {
		s.audit(ctx, p, "agent:tool:reject:"+act.ToolName, "agent.action", act.ID, map[string]any{
			"tool": act.ToolName,
		})
	}

	return &ActionResult{
		Action:    copied,
		Message:   "已取消该待执行操作",
		SessionID: copied.SessionID,
	}, nil
}

func (s *Service) syncMessageToolTraceAfterAction(ctx context.Context, p principal.Principal, act domain.PendingAction, newStatus, summary string) {
	if s.sessionRepo == nil || act.SessionID == "" {
		return
	}
	msgs, err := s.sessionRepo.ListMessages(ctx, p.EffectiveTenant(), act.SessionID)
	if err != nil {
		return
	}
	for i := range msgs {
		m := &msgs[i]
		if act.MessageID != "" && m.ID != act.MessageID {
			continue
		}
		changed := false
		for j := range m.ToolCalls {
			if m.ToolCalls[j].ToolName == act.ToolName && m.ToolCalls[j].Status == "pending_approval" {
				m.ToolCalls[j].Status = newStatus
				m.ToolCalls[j].Summary = summary
				changed = true
				break
			}
		}
		if changed {
			_ = s.sessionRepo.UpdateMessage(ctx, m)
			return
		}
	}
}

func (s *Service) syncSessionApprovalStatus(ctx context.Context, p principal.Principal, sessionID string) bool {
	if s.sessionRepo == nil || sessionID == "" {
		return false
	}
	actions, err := s.sessionRepo.ListPendingActionsBySession(ctx, p.EffectiveTenant(), sessionID)
	if err != nil {
		return false
	}
	hasPending := false
	for _, a := range actions {
		if a.Status == domain.ActionPending {
			hasPending = true
			break
		}
	}
	if !hasPending {
		if sess, err := s.sessionRepo.GetSession(ctx, p.EffectiveTenant(), p.ID, sessionID); err == nil && sess != nil && sess.Status == "awaiting_approval" {
			sess.Status = "idle"
			_ = s.sessionRepo.UpdateSession(ctx, sess)
		}
	}
	return hasPending
}

func (s *Service) visibleTools(ctx context.Context, p principal.Principal) []domain.ToolDef {
	all := s.registry.List()
	out := make([]domain.ToolDef, 0, len(all))
	for _, t := range all {
		if s.canUseTool(ctx, p, t) {
			out = append(out, t)
		}
	}
	return out
}

func (s *Service) canUseTool(ctx context.Context, p principal.Principal, t domain.ToolDef) bool {
	if t.RequiredPerm == "" || s.authz == nil {
		return true
	}
	dec, err := s.authz.Check(ctx, p, t.RequiredPerm, authzdomain.ResourceRef{Type: t.ResourceType})
	return err == nil && dec.Allowed
}

func (s *Service) createPendingAction(ctx context.Context, p principal.Principal, sessionID, messageID string, tool domain.ToolDef, args map[string]any) *domain.PendingAction {
	act := &domain.PendingAction{
		ID:          uuid.NewString(),
		TenantID:    p.EffectiveTenant(),
		UserID:      p.ID,
		SessionID:   sessionID,
		MessageID:   messageID,
		ToolName:    tool.Name,
		Title:       tool.Title,
		Description: tool.Description,
		Arguments:   args,
		Status:      domain.ActionPending,
		CreatedAt:   time.Now().UTC(),
	}
	s.mu.Lock()
	s.actions[act.ID] = act
	s.mu.Unlock()
	if s.sessionRepo != nil {
		_ = s.sessionRepo.CreatePendingAction(ctx, act)
	}
	copied := *act
	return &copied
}

func (s *Service) getOwnedAction(ctx context.Context, p principal.Principal, actionID string) (*domain.PendingAction, error) {
	s.mu.Lock()
	act, ok := s.actions[actionID]
	s.mu.Unlock()
	if !ok && s.sessionRepo != nil {
		dbAct, err := s.sessionRepo.GetPendingAction(ctx, p.EffectiveTenant(), actionID)
		if err != nil {
			return nil, err
		}
		if dbAct != nil {
			act = dbAct
			ok = true
			s.mu.Lock()
			s.actions[act.ID] = act
			s.mu.Unlock()
		}
	}
	if !ok {
		return nil, apperr.NotFound("未找到对应的待确认操作")
	}
	if act.TenantID != p.EffectiveTenant() || act.UserID != p.ID {
		return nil, apperr.Forbidden("只能确认或取消自己发起的操作")
	}
	return act, nil
}

func (s *Service) loadSessionHistoryAndPacks(ctx context.Context, p principal.Principal, sessionID string, allowedTools []domain.ToolDef, progressive bool) ([]domain.ChatMessage, []string) {
	staticSys := buildStaticSystemPromptWithPacks(allowedTools, progressive, s.registry.Packs())
	s.mu.Lock()
	st, ok := s.sessions[sessionID]
	s.mu.Unlock()
	if ok && st.TenantID == p.EffectiveTenant() && st.UserID == p.ID && len(st.Messages) > 0 {
		history := make([]domain.ChatMessage, len(st.Messages))
		copy(history, st.Messages)
		// Keep index 0 static & immutable for maximum prefix cache hits.
		history[0] = domain.ChatMessage{Role: domain.RoleSystem, Content: staticSys}
		packs := append([]string(nil), st.LoadedPacks...)
		return history, packs
	}

	history := []domain.ChatMessage{{Role: domain.RoleSystem, Content: staticSys}}
	if s.sessionRepo != nil && sessionID != "" {
		if msgs, err := s.sessionRepo.ListMessages(ctx, p.EffectiveTenant(), sessionID); err == nil {
			for _, m := range msgs {
				if m.Status == "streaming" || strings.TrimSpace(m.Content) == "" {
					continue
				}
				if m.Role == domain.RoleUser || m.Role == domain.RoleAssistant {
					history = append(history, domain.ChatMessage{
						Role:    m.Role,
						Content: m.Content,
					})
				}
			}
		}
	}
	return history, nil
}

func (s *Service) saveSessionWithPacks(p principal.Principal, sessionID string, msgs []domain.ChatMessage, packs []string, maxHistory int) {
	if maxHistory <= 0 {
		maxHistory = 24
	}
	if len(msgs) > maxHistory {
		trimmed := make([]domain.ChatMessage, 0, maxHistory)
		trimmed = append(trimmed, msgs[0])
		trimmed = append(trimmed, msgs[len(msgs)-(maxHistory-1):]...)
		msgs = trimmed
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	s.sessions[sessionID] = &sessionState{
		TenantID:    p.EffectiveTenant(),
		UserID:      p.ID,
		Messages:    msgs,
		LoadedPacks: append([]string(nil), packs...),
		Updated:     time.Now().UTC(),
	}
}

func (s *Service) runBuiltinToolMode(
	ctx context.Context,
	p principal.Principal,
	sessionID string,
	msg string,
	toolMap map[string]domain.ToolDef,
) (*ChatResult, error) {
	lower := strings.ToLower(msg)

	runOne := func(toolName string, args map[string]any) (*ChatResult, error) {
		tool, ok := toolMap[toolName]
		if !ok {
			return &ChatResult{
				SessionID:  sessionID,
				EngineMode: "builtin_tools",
				Reply:      fmt.Sprintf("当前账号没有调用工具 %s 的权限，请联系管理员授权。", toolName),
			}, nil
		}
		out, err := tool.Execute(ctx, p, args)
		if err != nil {
			return &ChatResult{
				SessionID:  sessionID,
				EngineMode: "builtin_tools",
				Reply:      fmt.Sprintf("执行 %s 失败：%v", tool.Title, err),
				ToolCalls:  []domain.ToolCallTrace{{ToolName: toolName, Arguments: args, Summary: err.Error(), Status: "error"}},
			}, nil
		}
		return &ChatResult{
			SessionID:  sessionID,
			EngineMode: "builtin_tools",
			Reply:      out,
			ToolCalls:  []domain.ToolCallTrace{{ToolName: toolName, Arguments: args, Summary: truncateRunes(out, 120), Status: "ok"}},
		}, nil
	}

	switch {
	case strings.Contains(msg, "概览") || strings.Contains(msg, "汇总") || strings.Contains(msg, "分布") || strings.Contains(msg, "统计") || strings.Contains(lower, "overview") || strings.Contains(lower, "summarize"):
		return runOne("get_org_overview", map[string]any{})

	case strings.Contains(msg, "停用") || strings.Contains(lower, "disabled"):
		return runOne("search_users", map[string]any{"status": "disabled", "limit": 10})

	case strings.Contains(msg, "模型") || strings.Contains(msg, "台账") || strings.Contains(lower, "model") || strings.Contains(lower, "ledger"):
		return runOne("list_dyn_models", map[string]any{})

	case strings.Contains(msg, "组织") || strings.Contains(msg, "部门") || strings.Contains(msg, "事业群") || strings.Contains(msg, "中心") || strings.Contains(lower, "org"):
		kw := extractKeyword(msg, []string{"搜索", "查找", "查询", "查看", "组织", "部门", "节点", "相关的", "相关", "一下", "search", "organizations", "matching", "find"})
		return runOne("search_organizations", map[string]any{"keyword": kw, "limit": 12})

	case strings.Contains(msg, "员工") || strings.Contains(msg, "人员") || strings.Contains(msg, "用户") || strings.Contains(msg, "找") || strings.Contains(lower, "user") || strings.Contains(lower, "hc"):
		kw := extractKeyword(msg, []string{"搜索", "查找", "查询", "找", "员工", "人员", "用户", "列表", "一下", "search", "find", "users", "list"})
		return runOne("search_users", map[string]any{"keyword": kw, "limit": 10})
	}

	var toolNames []string
	for _, t := range s.visibleTools(ctx, p) {
		toolNames = append(toolNames, fmt.Sprintf("• %s（%s）", t.Title, t.Name))
	}
	return &ChatResult{
		SessionID:  sessionID,
		EngineMode: "builtin_tools",
		Reply: "当前处于内置受控工具模式（尚未在系统内启用大模型配置）。\n\n" +
			"您现在可直接体验以下受控能力（全部继承您的实时权限范围）：\n" +
			strings.Join(toolNames, "\n") +
			"\n\n前往「平台管理 → 系统运维 → AI 模型配置」添加模型供应商并启用模型后，将自动开启多轮智能对话、多模型自动回退、图片理解与写操作确认卡片。",
	}, nil
}

var cleanPunctRe = regexp.MustCompile(`[，。！？、,.!?:：“”"'\s]+`)

func extractKeyword(raw string, stopwords []string) string {
	s := raw
	for _, w := range stopwords {
		s = strings.ReplaceAll(s, w, " ")
		s = strings.ReplaceAll(s, strings.ToUpper(w), " ")
	}
	s = strings.TrimSpace(cleanPunctRe.ReplaceAllString(s, " "))
	parts := strings.Fields(s)
	if len(parts) == 0 {
		return ""
	}
	return parts[0]
}

func truncateRunes(s string, max int) string {
	r := []rune(s)
	if len(r) <= max {
		return s
	}
	return string(r[:max]) + "…"
}
