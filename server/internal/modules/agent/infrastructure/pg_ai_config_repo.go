package infrastructure

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type aiAgentRow struct {
	ID             string    `gorm:"column:id;primaryKey"`
	TenantID       string    `gorm:"column:tenant_id"`
	Code           string    `gorm:"column:code"`
	Name           string    `gorm:"column:name"`
	Description    string    `gorm:"column:description"`
	SystemPrompt   string    `gorm:"column:system_prompt"`
	DefaultModelID *string   `gorm:"column:default_model_id"`
	SkillCodes     []byte    `gorm:"column:skill_codes;type:jsonb"`
	ToolNames      []byte    `gorm:"column:tool_names;type:jsonb"`
	Enabled        bool      `gorm:"column:enabled"`
	CreatedAt      time.Time `gorm:"column:created_at"`
	UpdatedAt      time.Time `gorm:"column:updated_at"`
}

func (aiAgentRow) TableName() string { return "ai_agents" }

type aiSkillRow struct {
	ID          string    `gorm:"column:id;primaryKey"`
	TenantID    string    `gorm:"column:tenant_id"`
	Code        string    `gorm:"column:code"`
	Name        string    `gorm:"column:name"`
	Description string    `gorm:"column:description"`
	ContentMD   string    `gorm:"column:content_md"`
	Enabled     bool      `gorm:"column:enabled"`
	CreatedAt   time.Time `gorm:"column:created_at"`
	UpdatedAt   time.Time `gorm:"column:updated_at"`
}

func (aiSkillRow) TableName() string { return "ai_skills" }

type aiMCPServerRow struct {
	ID              string     `gorm:"column:id;primaryKey"`
	TenantID        string     `gorm:"column:tenant_id"`
	Code            string     `gorm:"column:code"`
	Name            string     `gorm:"column:name"`
	EndpointURL     string     `gorm:"column:endpoint_url"`
	AuthType        string     `gorm:"column:auth_type"`
	AuthHeader      string     `gorm:"column:auth_header"`
	SecretEncrypted string     `gorm:"column:secret_encrypted"`
	Enabled         bool       `gorm:"column:enabled"`
	LastSyncAt      *time.Time `gorm:"column:last_sync_at"`
	LastSyncStatus  string     `gorm:"column:last_sync_status"`
	LastSyncError   string     `gorm:"column:last_sync_error"`
	CreatedAt       time.Time  `gorm:"column:created_at"`
	UpdatedAt       time.Time  `gorm:"column:updated_at"`
}

func (aiMCPServerRow) TableName() string { return "ai_mcp_servers" }

type aiMCPToolRow struct {
	ID              string    `gorm:"column:id;primaryKey"`
	TenantID        string    `gorm:"column:tenant_id"`
	ServerID        string    `gorm:"column:server_id"`
	QualifiedName   string    `gorm:"column:qualified_name"`
	ToolName        string    `gorm:"column:tool_name"`
	Description     string    `gorm:"column:description"`
	InputSchemaJSON []byte    `gorm:"column:input_schema_json;type:jsonb"`
	RiskLevel       string    `gorm:"column:risk_level"`
	Enabled         bool      `gorm:"column:enabled"`
	UpdatedAt       time.Time `gorm:"column:updated_at"`
}

func (aiMCPToolRow) TableName() string { return "ai_mcp_tools" }

type PgAIConfigRepository struct {
	db  *gorm.DB
	box *SecretBox
}

func NewPgAIConfigRepository(db *gorm.DB, box *SecretBox) *PgAIConfigRepository {
	return &PgAIConfigRepository{db: db, box: box}
}

func marshalList(items []string) []byte {
	if items == nil {
		items = []string{}
	}
	b, _ := json.Marshal(items)
	return b
}

func unmarshalList(raw []byte) []string {
	out := []string{}
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	if out == nil {
		out = []string{}
	}
	return out
}

func marshalObject(m map[string]any) []byte {
	if m == nil {
		m = map[string]any{}
	}
	b, _ := json.Marshal(m)
	return b
}

func unmarshalObject(raw []byte) map[string]any {
	out := map[string]any{}
	if len(raw) > 0 {
		_ = json.Unmarshal(raw, &out)
	}
	if out == nil {
		out = map[string]any{}
	}
	return out
}

// ---------- AI Agents ----------

func (r *PgAIConfigRepository) ListAIAgents(ctx context.Context, tenantID string) ([]domain.AIAgent, error) {
	var rows []aiAgentRow
	if err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Order("created_at ASC, code ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.AIAgent, 0, len(rows))
	for _, row := range rows {
		out = append(out, aiAgentToDomain(row))
	}
	return out, nil
}

func (r *PgAIConfigRepository) GetAIAgent(ctx context.Context, tenantID, id string) (*domain.AIAgent, error) {
	return r.findAgent(ctx, tenantID, "id = ?", id)
}

func (r *PgAIConfigRepository) GetAIAgentByCode(ctx context.Context, tenantID, code string) (*domain.AIAgent, error) {
	return r.findAgent(ctx, tenantID, "code = ?", code)
}

func (r *PgAIConfigRepository) findAgent(ctx context.Context, tenantID, cond string, arg any) (*domain.AIAgent, error) {
	var row aiAgentRow
	err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Where(cond, arg).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	item := aiAgentToDomain(row)
	return &item, nil
}

func aiAgentToDomain(row aiAgentRow) domain.AIAgent {
	return domain.AIAgent{
		ID: row.ID, TenantID: row.TenantID, Code: row.Code, Name: row.Name,
		Description: row.Description, SystemPrompt: row.SystemPrompt,
		DefaultModelID: row.DefaultModelID,
		SkillCodes:     unmarshalList(row.SkillCodes), ToolNames: unmarshalList(row.ToolNames),
		Enabled: row.Enabled, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}
}

func (r *PgAIConfigRepository) CreateAIAgent(ctx context.Context, item *domain.AIAgent) error {
	now := time.Now().UTC()
	row := aiAgentRow{
		ID: item.ID, TenantID: item.TenantID, Code: item.Code, Name: item.Name,
		Description: item.Description, SystemPrompt: item.SystemPrompt, DefaultModelID: item.DefaultModelID,
		SkillCodes: marshalList(item.SkillCodes), ToolNames: marshalList(item.ToolNames),
		Enabled: item.Enabled, CreatedAt: now, UpdatedAt: now,
	}
	return r.db.WithContext(ctx).Create(&row).Error
}

func (r *PgAIConfigRepository) UpdateAIAgent(ctx context.Context, item *domain.AIAgent) error {
	now := time.Now().UTC()
	return r.db.WithContext(ctx).Model(&aiAgentRow{}).
		Where("tenant_id = ? AND id = ?", item.TenantID, item.ID).
		Updates(map[string]any{
			"name": item.Name, "description": item.Description, "system_prompt": item.SystemPrompt,
			"default_model_id": item.DefaultModelID,
			"skill_codes":      marshalList(item.SkillCodes), "tool_names": marshalList(item.ToolNames),
			"enabled": item.Enabled, "updated_at": now,
		}).Error
}

func (r *PgAIConfigRepository) DeleteAIAgent(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).Delete(&aiAgentRow{}).Error
}

// ---------- AI Skills ----------

func (r *PgAIConfigRepository) ListAISkills(ctx context.Context, tenantID string) ([]domain.AISkill, error) {
	var rows []aiSkillRow
	if err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Order("created_at ASC, code ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.AISkill, 0, len(rows))
	for _, row := range rows {
		out = append(out, aiSkillToDomain(row))
	}
	return out, nil
}

func (r *PgAIConfigRepository) GetAISkill(ctx context.Context, tenantID, id string) (*domain.AISkill, error) {
	return r.findSkill(ctx, tenantID, "id = ?", id)
}

func (r *PgAIConfigRepository) GetAISkillByCode(ctx context.Context, tenantID, code string) (*domain.AISkill, error) {
	return r.findSkill(ctx, tenantID, "code = ?", code)
}

func (r *PgAIConfigRepository) findSkill(ctx context.Context, tenantID, cond string, arg any) (*domain.AISkill, error) {
	var row aiSkillRow
	err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Where(cond, arg).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	item := aiSkillToDomain(row)
	return &item, nil
}

func aiSkillToDomain(row aiSkillRow) domain.AISkill {
	return domain.AISkill{
		ID: row.ID, TenantID: row.TenantID, Code: row.Code, Name: row.Name,
		Description: row.Description, ContentMD: row.ContentMD, Enabled: row.Enabled,
		CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}
}

func (r *PgAIConfigRepository) CreateAISkill(ctx context.Context, item *domain.AISkill) error {
	now := time.Now().UTC()
	return r.db.WithContext(ctx).Create(&aiSkillRow{
		ID: item.ID, TenantID: item.TenantID, Code: item.Code, Name: item.Name,
		Description: item.Description, ContentMD: item.ContentMD, Enabled: item.Enabled,
		CreatedAt: now, UpdatedAt: now,
	}).Error
}

func (r *PgAIConfigRepository) UpdateAISkill(ctx context.Context, item *domain.AISkill) error {
	now := time.Now().UTC()
	return r.db.WithContext(ctx).Model(&aiSkillRow{}).
		Where("tenant_id = ? AND id = ?", item.TenantID, item.ID).
		Updates(map[string]any{
			"name": item.Name, "description": item.Description, "content_md": item.ContentMD,
			"enabled": item.Enabled, "updated_at": now,
		}).Error
}

func (r *PgAIConfigRepository) DeleteAISkill(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).Delete(&aiSkillRow{}).Error
}

// ---------- MCP Servers ----------

func (r *PgAIConfigRepository) ListMCPServers(ctx context.Context, tenantID string) ([]domain.AIMCPServer, error) {
	var rows []aiMCPServerRow
	if err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Order("created_at ASC, code ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.AIMCPServer, 0, len(rows))
	for _, row := range rows {
		out = append(out, r.mcpServerToDomain(row))
	}
	return out, nil
}

func (r *PgAIConfigRepository) GetMCPServer(ctx context.Context, tenantID, id string) (*domain.AIMCPServer, error) {
	return r.findMCPServer(ctx, tenantID, "id = ?", id)
}

func (r *PgAIConfigRepository) GetMCPServerByCode(ctx context.Context, tenantID, code string) (*domain.AIMCPServer, error) {
	return r.findMCPServer(ctx, tenantID, "code = ?", code)
}

func (r *PgAIConfigRepository) findMCPServer(ctx context.Context, tenantID, cond string, arg any) (*domain.AIMCPServer, error) {
	var row aiMCPServerRow
	err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Where(cond, arg).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	item := r.mcpServerToDomain(row)
	return &item, nil
}

func (r *PgAIConfigRepository) mcpServerToDomain(row aiMCPServerRow) domain.AIMCPServer {
	mask := ""
	if row.SecretEncrypted != "" {
		mask = "••••••••"
		if plain, err := r.box.Decrypt(row.SecretEncrypted); err == nil {
			mask = MaskAPIKey(plain)
		}
	}
	return domain.AIMCPServer{
		ID: row.ID, TenantID: row.TenantID, Code: row.Code, Name: row.Name,
		EndpointURL: row.EndpointURL, AuthType: row.AuthType, AuthHeader: row.AuthHeader,
		SecretEncrypted: row.SecretEncrypted, HasSecret: row.SecretEncrypted != "", SecretMask: mask,
		Enabled: row.Enabled, LastSyncAt: row.LastSyncAt, LastSyncStatus: row.LastSyncStatus,
		LastSyncError: row.LastSyncError, CreatedAt: row.CreatedAt, UpdatedAt: row.UpdatedAt,
	}
}

func (r *PgAIConfigRepository) GetMCPServerSecret(ctx context.Context, tenantID, id string) (string, error) {
	var row aiMCPServerRow
	err := r.db.WithContext(ctx).Select("secret_encrypted").Where("tenant_id = ? AND id = ?", tenantID, id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return "", nil
	}
	if err != nil || row.SecretEncrypted == "" {
		return "", err
	}
	return r.box.Decrypt(row.SecretEncrypted)
}

func (r *PgAIConfigRepository) CreateMCPServer(ctx context.Context, item *domain.AIMCPServer, plainSecret string) error {
	enc, err := r.box.Encrypt(plainSecret)
	if err != nil {
		return err
	}
	now := time.Now().UTC()
	return r.db.WithContext(ctx).Create(&aiMCPServerRow{
		ID: item.ID, TenantID: item.TenantID, Code: item.Code, Name: item.Name,
		EndpointURL: item.EndpointURL, AuthType: item.AuthType, AuthHeader: item.AuthHeader,
		SecretEncrypted: enc, Enabled: item.Enabled,
		CreatedAt: now, UpdatedAt: now,
	}).Error
}

func (r *PgAIConfigRepository) UpdateMCPServer(ctx context.Context, item *domain.AIMCPServer, plainSecret *string) error {
	updates := map[string]any{
		"name": item.Name, "endpoint_url": item.EndpointURL, "auth_type": item.AuthType,
		"auth_header": item.AuthHeader, "enabled": item.Enabled, "updated_at": time.Now().UTC(),
	}
	if plainSecret != nil {
		enc, err := r.box.Encrypt(*plainSecret)
		if err != nil {
			return err
		}
		updates["secret_encrypted"] = enc
	}
	return r.db.WithContext(ctx).Model(&aiMCPServerRow{}).
		Where("tenant_id = ? AND id = ?", item.TenantID, item.ID).
		Updates(updates).Error
}

func (r *PgAIConfigRepository) UpdateMCPServerSyncStatus(ctx context.Context, tenantID, id, status, errMsg string, at time.Time) error {
	return r.db.WithContext(ctx).Model(&aiMCPServerRow{}).
		Where("tenant_id = ? AND id = ?", tenantID, id).
		Updates(map[string]any{
			"last_sync_at": at, "last_sync_status": status, "last_sync_error": errMsg, "updated_at": at,
		}).Error
}

func (r *PgAIConfigRepository) DeleteMCPServer(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).Delete(&aiMCPServerRow{}).Error
}

// ---------- MCP Tools ----------

func (r *PgAIConfigRepository) ListMCPTools(ctx context.Context, tenantID string) ([]domain.AIMCPTool, error) {
	var rows []aiMCPToolRow
	if err := r.db.WithContext(ctx).Where("tenant_id = ?", tenantID).Order("qualified_name ASC").Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.AIMCPTool, 0, len(rows))
	for _, row := range rows {
		out = append(out, mcpToolToDomain(row))
	}
	return out, nil
}

func (r *PgAIConfigRepository) GetMCPTool(ctx context.Context, tenantID, id string) (*domain.AIMCPTool, error) {
	var row aiMCPToolRow
	err := r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	item := mcpToolToDomain(row)
	return &item, nil
}

func mcpToolToDomain(row aiMCPToolRow) domain.AIMCPTool {
	return domain.AIMCPTool{
		ID: row.ID, TenantID: row.TenantID, ServerID: row.ServerID,
		QualifiedName: row.QualifiedName, ToolName: row.ToolName, Description: row.Description,
		InputSchemaJSON: unmarshalObject(row.InputSchemaJSON),
		RiskLevel:       row.RiskLevel, Enabled: row.Enabled, UpdatedAt: row.UpdatedAt,
	}
}

func (r *PgAIConfigRepository) CreateMCPTool(ctx context.Context, item *domain.AIMCPTool) error {
	now := time.Now().UTC()
	return r.db.WithContext(ctx).Create(&aiMCPToolRow{
		ID: item.ID, TenantID: item.TenantID, ServerID: item.ServerID,
		QualifiedName: item.QualifiedName, ToolName: item.ToolName, Description: item.Description,
		InputSchemaJSON: marshalObject(item.InputSchemaJSON),
		RiskLevel:       item.RiskLevel, Enabled: item.Enabled, UpdatedAt: now,
	}).Error
}

func (r *PgAIConfigRepository) UpdateMCPTool(ctx context.Context, item *domain.AIMCPTool) error {
	now := time.Now().UTC()
	return r.db.WithContext(ctx).Model(&aiMCPToolRow{}).
		Where("tenant_id = ? AND id = ?", item.TenantID, item.ID).
		Updates(map[string]any{
			"description": item.Description, "input_schema_json": marshalObject(item.InputSchemaJSON),
			"risk_level": item.RiskLevel, "enabled": item.Enabled, "updated_at": now,
		}).Error
}

func (r *PgAIConfigRepository) DeleteMCPTool(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).Delete(&aiMCPToolRow{}).Error
}

func (r *PgAIConfigRepository) UpsertSyncedMCPTools(ctx context.Context, tenantID, serverID, serverCode string, tools []domain.AIMCPTool) error {
	if len(tools) == 0 {
		return nil
	}
	now := time.Now().UTC()
	rows := make([]aiMCPToolRow, 0, len(tools))
	for _, t := range tools {
		schema := t.InputSchemaJSON
		if len(schema) == 0 {
			schema = map[string]any{"type": "object", "properties": map[string]any{}}
		}
		rows = append(rows, aiMCPToolRow{
			ID: t.ID, TenantID: tenantID, ServerID: serverID,
			QualifiedName: serverCode + "_" + t.ToolName, ToolName: t.ToolName,
			Description: t.Description, InputSchemaJSON: marshalObject(schema),
			RiskLevel: domain.MCPRiskRead, Enabled: true, UpdatedAt: now,
		})
	}
	return r.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "tenant_id"}, {Name: "qualified_name"}},
		DoUpdates: clause.AssignmentColumns([]string{"server_id", "tool_name", "description", "input_schema_json", "updated_at"}),
	}).CreateInBatches(&rows, 200).Error
}
