package application

import (
	"context"
	"net/http"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

var aiCodeRe = regexp.MustCompile(`^[a-z][a-z0-9_-]{1,63}$`)

type SaveAIAgentInput struct {
	Code           string   `json:"code"`
	Name           string   `json:"name"`
	Description    string   `json:"description"`
	SystemPrompt   string   `json:"system_prompt"`
	DefaultModelID *string  `json:"default_model_id"`
	SkillCodes     []string `json:"skill_codes"`
	ToolNames      []string `json:"tool_names"`
	Enabled        *bool    `json:"enabled"`
}

type SaveAISkillInput struct {
	Code        string `json:"code"`
	Name        string `json:"name"`
	Description string `json:"description"`
	ContentMD   string `json:"content_md"`
	Enabled     *bool  `json:"enabled"`
}

type SaveMCPServerInput struct {
	Code        string `json:"code"`
	Name        string `json:"name"`
	EndpointURL string `json:"endpoint_url"`
	AuthType    string `json:"auth_type"`
	AuthHeader  string `json:"auth_header"`
	Secret      string `json:"secret"`
	Enabled     *bool  `json:"enabled"`
}

type CreateMCPToolInput struct {
	ServerID        string         `json:"server_id"`
	ToolName        string         `json:"tool_name"`
	Description     string         `json:"description"`
	RiskLevel       string         `json:"risk_level"`
	InputSchemaJSON map[string]any `json:"input_schema_json"`
	Enabled         *bool          `json:"enabled"`
}

type UpdateMCPToolInput struct {
	Description     *string        `json:"description"`
	RiskLevel       *string        `json:"risk_level"`
	InputSchemaJSON map[string]any `json:"input_schema_json"`
	Enabled         *bool          `json:"enabled"`
}

type MCPSyncResult struct {
	Synced int                 `json:"synced"`
	Server *domain.AIMCPServer `json:"server"`
}

// AIConfigService manages lightweight, directly-effective AI configuration.
type AIConfigService struct {
	svc        *Service
	aiRepo     domain.AIConfigRepository
	httpClient *http.Client
}

func NewAIConfigService(svc *Service, repo domain.AIConfigRepository) *AIConfigService {
	return &AIConfigService{
		svc:    svc,
		aiRepo: repo,
		httpClient: &http.Client{
			Timeout: 15 * time.Second,
		},
	}
}

func (s *AIConfigService) SetHTTPClient(client *http.Client) {
	if client != nil {
		s.httpClient = client
	}
}

func (s *Service) SetAIConfigService(ai *AIConfigService) {
	s.aiConfig = ai
}

func (s *Service) AIConfig() *AIConfigService {
	return s.aiConfig
}

func (s *AIConfigService) audit(ctx context.Context, p principal.Principal, action, resourceType, id string, detail map[string]any) {
	if s.svc != nil && s.svc.audit != nil {
		s.svc.audit(ctx, p, action, resourceType, id, detail)
	}
}

func enabledOrDefault(v *bool, def bool) bool {
	if v == nil {
		return def
	}
	return *v
}

func cleanStringSlice(in []string) []string {
	seen := make(map[string]bool, len(in))
	out := make([]string, 0, len(in))
	for _, item := range in {
		v := strings.TrimSpace(item)
		if v == "" || seen[v] {
			continue
		}
		seen[v] = true
		out = append(out, v)
	}
	return out
}

// ---------- AI Agents ----------

func (s *AIConfigService) ListAIAgents(ctx context.Context, p principal.Principal) ([]domain.AIAgent, error) {
	items, err := s.aiRepo.ListAIAgents(ctx, p.EffectiveTenant())
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []domain.AIAgent{}
	}
	return items, nil
}

func (s *AIConfigService) CreateAIAgent(ctx context.Context, p principal.Principal, in SaveAIAgentInput) (*domain.AIAgent, error) {
	tid := p.EffectiveTenant()
	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !aiCodeRe.MatchString(code) {
		return nil, apperr.Validation("Agent 标识须为 2–64 位小写字母开头，仅含小写字母、数字、中划线或下划线")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("Agent 名称不能为空")
	}
	existing, err := s.aiRepo.GetAIAgentByCode(ctx, tid, code)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return nil, apperr.Conflict("该 Agent 标识已存在")
	}
	modelID, err := s.normalizeModelID(ctx, tid, in.DefaultModelID)
	if err != nil {
		return nil, err
	}
	now := time.Now().UTC()
	item := &domain.AIAgent{
		ID: uuid.NewString(), TenantID: tid, Code: code, Name: name,
		Description: strings.TrimSpace(in.Description), SystemPrompt: in.SystemPrompt,
		DefaultModelID: modelID, SkillCodes: cleanStringSlice(in.SkillCodes),
		ToolNames: cleanStringSlice(in.ToolNames), Enabled: enabledOrDefault(in.Enabled, true),
		CreatedAt: now, UpdatedAt: now,
	}
	if err := s.aiRepo.CreateAIAgent(ctx, item); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:ai_agent:create", "agent.ai_agent", item.ID, map[string]any{
		"code": item.Code, "name": item.Name, "skill_codes": item.SkillCodes, "tool_names": item.ToolNames, "enabled": item.Enabled,
	})
	return item, nil
}

func (s *AIConfigService) UpdateAIAgent(ctx context.Context, p principal.Principal, id string, in SaveAIAgentInput) (*domain.AIAgent, error) {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetAIAgent(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, apperr.NotFound("Agent 定义不存在")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("Agent 名称不能为空")
	}
	modelID, err := s.normalizeModelID(ctx, tid, in.DefaultModelID)
	if err != nil {
		return nil, err
	}
	item.Name = name
	item.Description = strings.TrimSpace(in.Description)
	item.SystemPrompt = in.SystemPrompt
	item.DefaultModelID = modelID
	item.SkillCodes = cleanStringSlice(in.SkillCodes)
	item.ToolNames = cleanStringSlice(in.ToolNames)
	item.Enabled = enabledOrDefault(in.Enabled, item.Enabled)
	if err := s.aiRepo.UpdateAIAgent(ctx, item); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:ai_agent:update", "agent.ai_agent", item.ID, map[string]any{
		"code": item.Code, "name": item.Name, "skill_codes": item.SkillCodes, "tool_names": item.ToolNames, "enabled": item.Enabled,
	})
	return s.aiRepo.GetAIAgent(ctx, tid, id)
}

func (s *AIConfigService) DeleteAIAgent(ctx context.Context, p principal.Principal, id string) error {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetAIAgent(ctx, tid, id)
	if err != nil {
		return err
	}
	if item == nil {
		return apperr.NotFound("Agent 定义不存在")
	}
	if err := s.aiRepo.DeleteAIAgent(ctx, tid, id); err != nil {
		return err
	}
	s.audit(ctx, p, "agent:ai_agent:delete", "agent.ai_agent", id, map[string]any{"code": item.Code, "name": item.Name})
	return nil
}

func (s *AIConfigService) normalizeModelID(ctx context.Context, tenantID string, id *string) (*string, error) {
	if id == nil || strings.TrimSpace(*id) == "" {
		return nil, nil
	}
	trimmed := strings.TrimSpace(*id)
	if s.svc != nil && s.svc.repo != nil {
		profile, err := s.svc.repo.GetByID(ctx, tenantID, trimmed)
		if err != nil {
			return nil, err
		}
		if profile == nil {
			return nil, apperr.Validation("所选默认模型不存在")
		}
	}
	return &trimmed, nil
}

// ---------- AI Skills ----------

func (s *AIConfigService) ListAISkills(ctx context.Context, p principal.Principal) ([]domain.AISkill, error) {
	items, err := s.aiRepo.ListAISkills(ctx, p.EffectiveTenant())
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []domain.AISkill{}
	}
	return items, nil
}

func (s *AIConfigService) CreateAISkill(ctx context.Context, p principal.Principal, in SaveAISkillInput) (*domain.AISkill, error) {
	tid := p.EffectiveTenant()
	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !aiCodeRe.MatchString(code) {
		return nil, apperr.Validation("技能标识须为 2–64 位小写字母开头，仅含小写字母、数字、中划线或下划线")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("技能名称不能为空")
	}
	existing, err := s.aiRepo.GetAISkillByCode(ctx, tid, code)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return nil, apperr.Conflict("该技能标识已存在")
	}
	now := time.Now().UTC()
	item := &domain.AISkill{
		ID: uuid.NewString(), TenantID: tid, Code: code, Name: name,
		Description: strings.TrimSpace(in.Description), ContentMD: in.ContentMD,
		Enabled: enabledOrDefault(in.Enabled, true), CreatedAt: now, UpdatedAt: now,
	}
	if err := s.aiRepo.CreateAISkill(ctx, item); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:ai_skill:create", "agent.ai_skill", item.ID, map[string]any{"code": item.Code, "name": item.Name, "enabled": item.Enabled})
	return item, nil
}

func (s *AIConfigService) UpdateAISkill(ctx context.Context, p principal.Principal, id string, in SaveAISkillInput) (*domain.AISkill, error) {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetAISkill(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, apperr.NotFound("技能不存在")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("技能名称不能为空")
	}
	item.Name = name
	item.Description = strings.TrimSpace(in.Description)
	item.ContentMD = in.ContentMD
	item.Enabled = enabledOrDefault(in.Enabled, item.Enabled)
	if err := s.aiRepo.UpdateAISkill(ctx, item); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:ai_skill:update", "agent.ai_skill", item.ID, map[string]any{"code": item.Code, "name": item.Name, "enabled": item.Enabled})
	return s.aiRepo.GetAISkill(ctx, tid, id)
}

func (s *AIConfigService) DeleteAISkill(ctx context.Context, p principal.Principal, id string) error {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetAISkill(ctx, tid, id)
	if err != nil {
		return err
	}
	if item == nil {
		return apperr.NotFound("技能不存在")
	}
	if err := s.aiRepo.DeleteAISkill(ctx, tid, id); err != nil {
		return err
	}
	s.audit(ctx, p, "agent:ai_skill:delete", "agent.ai_skill", id, map[string]any{"code": item.Code, "name": item.Name})
	return nil
}
