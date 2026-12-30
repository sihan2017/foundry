package infrastructure

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"gorm.io/gorm"
)

type providerRow struct {
	ID             string    `gorm:"column:id;primaryKey"`
	TenantID       string    `gorm:"column:tenant_id"`
	Code           string    `gorm:"column:code"`
	Name           string    `gorm:"column:name"`
	Description    string    `gorm:"column:description"`
	Protocol       string    `gorm:"column:protocol"`
	BaseURL        string    `gorm:"column:base_url"`
	APIKeyEnc      string    `gorm:"column:api_key_enc"`
	APIKeyMask     string    `gorm:"column:api_key_mask"`
	ByAzure        bool      `gorm:"column:by_azure"`
	APIVersion     string    `gorm:"column:api_version"`
	TimeoutSeconds int       `gorm:"column:timeout_seconds"`
	Enabled        bool      `gorm:"column:enabled"`
	CreatedAt      time.Time `gorm:"column:created_at"`
	UpdatedAt      time.Time `gorm:"column:updated_at"`
}

func (providerRow) TableName() string {
	return "sys_agent_providers"
}

type modelProfileRow struct {
	ID                  string    `gorm:"column:id;primaryKey"`
	TenantID            string    `gorm:"column:tenant_id"`
	ProviderID          *string   `gorm:"column:provider_id"`
	Code                string    `gorm:"column:code"`
	Name                string    `gorm:"column:name"`
	Description         string    `gorm:"column:description"`
	Provider            string    `gorm:"column:provider"`
	BaseURL             string    `gorm:"column:base_url"`
	APIKeyEnc           string    `gorm:"column:api_key_enc"`
	APIKeyMask          string    `gorm:"column:api_key_mask"`
	Model               string    `gorm:"column:model"`
	ByAzure             bool      `gorm:"column:by_azure"`
	APIVersion          string    `gorm:"column:api_version"`
	Enabled             bool      `gorm:"column:enabled"`
	IsDefault           bool      `gorm:"column:is_default"`
	Priority            int       `gorm:"column:priority"`
	FallbackIDs         []byte    `gorm:"column:fallback_ids;type:jsonb"`
	ContextWindow       int       `gorm:"column:context_window"`
	MaxInputTokens      *int      `gorm:"column:max_input_tokens"`
	MaxHistoryMessages  int       `gorm:"column:max_history_messages"`
	MaxTokens           *int      `gorm:"column:max_tokens"`
	MaxCompletionTokens *int      `gorm:"column:max_completion_tokens"`
	Temperature         *float64  `gorm:"column:temperature"`
	TopP                *float64  `gorm:"column:top_p"`
	PresencePenalty     *float64  `gorm:"column:presence_penalty"`
	FrequencyPenalty    *float64  `gorm:"column:frequency_penalty"`
	Seed                *int      `gorm:"column:seed"`
	TimeoutSeconds      int       `gorm:"column:timeout_seconds"`
	ReasoningEffort     string    `gorm:"column:reasoning_effort"`
	StopSequences       []byte    `gorm:"column:stop_sequences;type:jsonb"`
	ExtraFields         []byte    `gorm:"column:extra_fields;type:jsonb"`
	SupportsVision      bool      `gorm:"column:supports_vision"`
	SupportsTools       bool      `gorm:"column:supports_tools"`
	SupportsReasoning   bool      `gorm:"column:supports_reasoning"`
	ImageDetail         string    `gorm:"column:image_detail"`
	CreatedAt           time.Time `gorm:"column:created_at"`
	UpdatedAt           time.Time `gorm:"column:updated_at"`
}

func (modelProfileRow) TableName() string {
	return "sys_agent_model_profiles"
}

type PgModelProfileRepository struct {
	db  *gorm.DB
	box *SecretBox
}

func NewPgModelProfileRepository(db *gorm.DB, box *SecretBox) *PgModelProfileRepository {
	return &PgModelProfileRepository{db: db, box: box}
}

// ---------- Providers ----------

func (r *PgModelProfileRepository) ListProviders(ctx context.Context, tenantID string) ([]domain.ModelProvider, error) {
	var rows []providerRow
	if err := r.db.WithContext(ctx).
		Where("tenant_id = ?", tenantID).
		Order("created_at ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.ModelProvider, 0, len(rows))
	for _, row := range rows {
		p, err := r.providerToDomain(row)
		if err != nil {
			return nil, err
		}
		out = append(out, p)
	}
	return out, nil
}

func (r *PgModelProfileRepository) GetProviderByID(ctx context.Context, tenantID, id string) (*domain.ModelProvider, error) {
	var row providerRow
	err := r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p, err := r.providerToDomain(row)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *PgModelProfileRepository) GetProviderByCode(ctx context.Context, tenantID, code string) (*domain.ModelProvider, error) {
	var row providerRow
	err := r.db.WithContext(ctx).Where("tenant_id = ? AND code = ?", tenantID, code).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	p, err := r.providerToDomain(row)
	if err != nil {
		return nil, err
	}
	return &p, nil
}

func (r *PgModelProfileRepository) CreateProvider(ctx context.Context, provider *domain.ModelProvider) error {
	row, err := r.providerFromDomain(*provider)
	if err != nil {
		return err
	}
	return r.db.WithContext(ctx).Create(&row).Error
}

func (r *PgModelProfileRepository) UpdateProvider(ctx context.Context, provider *domain.ModelProvider, updateAPIKey bool) error {
	row, err := r.providerFromDomain(*provider)
	if err != nil {
		return err
	}
	updates := map[string]any{
		"name":            row.Name,
		"description":     row.Description,
		"protocol":        row.Protocol,
		"base_url":        row.BaseURL,
		"by_azure":        row.ByAzure,
		"api_version":     row.APIVersion,
		"timeout_seconds": row.TimeoutSeconds,
		"enabled":         row.Enabled,
		"updated_at":      row.UpdatedAt,
	}
	if updateAPIKey {
		updates["api_key_enc"] = row.APIKeyEnc
		updates["api_key_mask"] = row.APIKeyMask
	}
	return r.db.WithContext(ctx).Model(&providerRow{}).
		Where("tenant_id = ? AND id = ?", row.TenantID, row.ID).
		Updates(updates).Error
}

func (r *PgModelProfileRepository) DeleteProvider(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).Delete(&providerRow{}).Error
}

func (r *PgModelProfileRepository) providerFromDomain(p domain.ModelProvider) (providerRow, error) {
	encKey := ""
	mask := p.APIKeyMask
	if p.APIKey != "" {
		var err error
		encKey, err = r.box.Encrypt(p.APIKey)
		if err != nil {
			return providerRow{}, err
		}
		mask = MaskAPIKey(p.APIKey)
	}
	return providerRow{
		ID:             p.ID,
		TenantID:       p.TenantID,
		Code:           p.Code,
		Name:           p.Name,
		Description:    p.Description,
		Protocol:       p.Protocol,
		BaseURL:        p.BaseURL,
		APIKeyEnc:      encKey,
		APIKeyMask:     mask,
		ByAzure:        p.ByAzure,
		APIVersion:     p.APIVersion,
		TimeoutSeconds: p.TimeoutSeconds,
		Enabled:        p.Enabled,
		CreatedAt:      p.CreatedAt,
		UpdatedAt:      p.UpdatedAt,
	}, nil
}

func (r *PgModelProfileRepository) providerToDomain(row providerRow) (domain.ModelProvider, error) {
	plainKey := ""
	if row.APIKeyEnc != "" {
		var err error
		plainKey, err = r.box.Decrypt(row.APIKeyEnc)
		if err != nil {
			return domain.ModelProvider{}, err
		}
	}
	return domain.ModelProvider{
		ID:             row.ID,
		TenantID:       row.TenantID,
		Code:           row.Code,
		Name:           row.Name,
		Description:    row.Description,
		Protocol:       row.Protocol,
		BaseURL:        row.BaseURL,
		APIKey:         plainKey,
		APIKeyMask:     row.APIKeyMask,
		HasAPIKey:      row.APIKeyEnc != "",
		ByAzure:        row.ByAzure,
		APIVersion:     row.APIVersion,
		TimeoutSeconds: row.TimeoutSeconds,
		Enabled:        row.Enabled,
		CreatedAt:      row.CreatedAt,
		UpdatedAt:      row.UpdatedAt,
	}, nil
}

// ---------- Models ----------

func (r *PgModelProfileRepository) List(ctx context.Context, tenantID string) ([]domain.ModelProfile, error) {
	providers, err := r.ListProviders(ctx, tenantID)
	if err != nil {
		return nil, err
	}
	provMap := make(map[string]domain.ModelProvider, len(providers))
	for _, p := range providers {
		provMap[p.ID] = p
	}

	var rows []modelProfileRow
	err = r.db.WithContext(ctx).
		Where("tenant_id = ?", tenantID).
		Order("is_default DESC, priority ASC, created_at ASC").
		Find(&rows).Error
	if err != nil {
		return nil, err
	}
	out := make([]domain.ModelProfile, 0, len(rows))
	for _, row := range rows {
		m, err := r.toDomain(row, provMap)
		if err != nil {
			return nil, err
		}
		out = append(out, m)
	}
	return out, nil
}

func (r *PgModelProfileRepository) GetByID(ctx context.Context, tenantID, id string) (*domain.ModelProfile, error) {
	var row modelProfileRow
	err := r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	provMap := map[string]domain.ModelProvider{}
	if row.ProviderID != nil && *row.ProviderID != "" {
		if p, err := r.GetProviderByID(ctx, tenantID, *row.ProviderID); err == nil && p != nil {
			provMap[p.ID] = *p
		}
	}
	m, err := r.toDomain(row, provMap)
	if err != nil {
		return nil, err
	}
	return &m, nil
}

func (r *PgModelProfileRepository) GetByCode(ctx context.Context, tenantID, code string) (*domain.ModelProfile, error) {
	var row modelProfileRow
	err := r.db.WithContext(ctx).Where("tenant_id = ? AND code = ?", tenantID, code).First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	provMap := map[string]domain.ModelProvider{}
	if row.ProviderID != nil && *row.ProviderID != "" {
		if p, err := r.GetProviderByID(ctx, tenantID, *row.ProviderID); err == nil && p != nil {
			provMap[p.ID] = *p
		}
	}
	m, err := r.toDomain(row, provMap)
	if err != nil {
		return nil, err
	}
	return &m, nil
}

func (r *PgModelProfileRepository) Create(ctx context.Context, profile *domain.ModelProfile) error {
	row, err := r.fromDomain(*profile)
	if err != nil {
		return err
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if row.IsDefault {
			if err := tx.Model(&modelProfileRow{}).
				Where("tenant_id = ? AND is_default = ?", row.TenantID, true).
				Update("is_default", false).Error; err != nil {
				return err
			}
		}
		return tx.Create(&row).Error
	})
}

func (r *PgModelProfileRepository) Update(ctx context.Context, profile *domain.ModelProfile, updateAPIKey bool) error {
	row, err := r.fromDomain(*profile)
	if err != nil {
		return err
	}
	return r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if row.IsDefault {
			if err := tx.Model(&modelProfileRow{}).
				Where("tenant_id = ? AND id <> ? AND is_default = ?", row.TenantID, row.ID, true).
				Update("is_default", false).Error; err != nil {
				return err
			}
		}
		updates := map[string]any{
			"provider_id":           row.ProviderID,
			"name":                  row.Name,
			"description":           row.Description,
			"provider":              row.Provider,
			"base_url":              row.BaseURL,
			"model":                 row.Model,
			"by_azure":              row.ByAzure,
			"api_version":           row.APIVersion,
			"enabled":               row.Enabled,
			"is_default":            row.IsDefault,
			"priority":              row.Priority,
			"fallback_ids":          row.FallbackIDs,
			"context_window":        row.ContextWindow,
			"max_input_tokens":      row.MaxInputTokens,
			"max_history_messages":  row.MaxHistoryMessages,
			"max_tokens":            row.MaxTokens,
			"max_completion_tokens": row.MaxCompletionTokens,
			"temperature":           row.Temperature,
			"top_p":                 row.TopP,
			"presence_penalty":      row.PresencePenalty,
			"frequency_penalty":     row.FrequencyPenalty,
			"seed":                  row.Seed,
			"timeout_seconds":       row.TimeoutSeconds,
			"reasoning_effort":      row.ReasoningEffort,
			"stop_sequences":        row.StopSequences,
			"extra_fields":          row.ExtraFields,
			"supports_vision":       row.SupportsVision,
			"supports_tools":        row.SupportsTools,
			"supports_reasoning":    row.SupportsReasoning,
			"image_detail":          row.ImageDetail,
			"updated_at":            row.UpdatedAt,
		}
		if updateAPIKey {
			updates["api_key_enc"] = row.APIKeyEnc
			updates["api_key_mask"] = row.APIKeyMask
		}
		return tx.Model(&modelProfileRow{}).
			Where("tenant_id = ? AND id = ?", row.TenantID, row.ID).
			Updates(updates).Error
	})
}

func (r *PgModelProfileRepository) Delete(ctx context.Context, tenantID, id string) error {
	return r.db.WithContext(ctx).Where("tenant_id = ? AND id = ?", tenantID, id).Delete(&modelProfileRow{}).Error
}

func (r *PgModelProfileRepository) fromDomain(p domain.ModelProfile) (modelProfileRow, error) {
	encKey := ""
	mask := p.APIKeyMask
	if p.ProviderID == "" && p.APIKey != "" {
		var err error
		encKey, err = r.box.Encrypt(p.APIKey)
		if err != nil {
			return modelProfileRow{}, err
		}
		mask = MaskAPIKey(p.APIKey)
	}

	var pid *string
	if p.ProviderID != "" {
		v := p.ProviderID
		pid = &v
	}

	fallbackJSON, _ := json.Marshal(nonNilSlice(p.FallbackIDs))
	stopJSON, _ := json.Marshal(nonNilSlice(p.StopSequences))
	extraMap := p.ExtraFields
	if extraMap == nil {
		extraMap = map[string]any{}
	}
	extraJSON, _ := json.Marshal(extraMap)

	return modelProfileRow{
		ID:                  p.ID,
		TenantID:            p.TenantID,
		ProviderID:          pid,
		Code:                p.Code,
		Name:                p.Name,
		Description:         p.Description,
		Provider:            p.Provider,
		BaseURL:             p.BaseURL,
		APIKeyEnc:           encKey,
		APIKeyMask:          mask,
		Model:               p.Model,
		ByAzure:             p.ByAzure,
		APIVersion:          p.APIVersion,
		Enabled:             p.Enabled,
		IsDefault:           p.IsDefault,
		Priority:            p.Priority,
		FallbackIDs:         fallbackJSON,
		ContextWindow:       p.ContextWindow,
		MaxInputTokens:      p.MaxInputTokens,
		MaxHistoryMessages:  p.MaxHistoryMessages,
		MaxTokens:           p.MaxTokens,
		MaxCompletionTokens: p.MaxCompletionTokens,
		Temperature:         f32ToF64Ptr(p.Temperature),
		TopP:                f32ToF64Ptr(p.TopP),
		PresencePenalty:     f32ToF64Ptr(p.PresencePenalty),
		FrequencyPenalty:    f32ToF64Ptr(p.FrequencyPenalty),
		Seed:                p.Seed,
		TimeoutSeconds:      p.TimeoutSeconds,
		ReasoningEffort:     p.ReasoningEffort,
		StopSequences:       stopJSON,
		ExtraFields:         extraJSON,
		SupportsVision:      p.SupportsVision,
		SupportsTools:       p.SupportsTools,
		SupportsReasoning:   p.SupportsReasoning,
		ImageDetail:         p.ImageDetail,
		CreatedAt:           p.CreatedAt,
		UpdatedAt:           p.UpdatedAt,
	}, nil
}

func (r *PgModelProfileRepository) toDomain(row modelProfileRow, provMap map[string]domain.ModelProvider) (domain.ModelProfile, error) {
	var fallbacks []string
	_ = json.Unmarshal(row.FallbackIDs, &fallbacks)
	var stops []string
	_ = json.Unmarshal(row.StopSequences, &stops)
	var extra map[string]any
	_ = json.Unmarshal(row.ExtraFields, &extra)

	m := domain.ModelProfile{
		ID:                  row.ID,
		TenantID:            row.TenantID,
		Code:                row.Code,
		Name:                row.Name,
		Description:         row.Description,
		Provider:            row.Provider,
		BaseURL:             row.BaseURL,
		APIKeyMask:          row.APIKeyMask,
		HasAPIKey:           row.APIKeyEnc != "",
		ProviderEnabled:     true,
		Model:               row.Model,
		ByAzure:             row.ByAzure,
		APIVersion:          row.APIVersion,
		Enabled:             row.Enabled,
		IsDefault:           row.IsDefault,
		Priority:            row.Priority,
		FallbackIDs:         nonNilSlice(fallbacks),
		ContextWindow:       row.ContextWindow,
		MaxInputTokens:      row.MaxInputTokens,
		MaxHistoryMessages:  row.MaxHistoryMessages,
		MaxTokens:           row.MaxTokens,
		MaxCompletionTokens: row.MaxCompletionTokens,
		Temperature:         f64ToF32Ptr(row.Temperature),
		TopP:                f64ToF32Ptr(row.TopP),
		PresencePenalty:     f64ToF32Ptr(row.PresencePenalty),
		FrequencyPenalty:    f64ToF32Ptr(row.FrequencyPenalty),
		Seed:                row.Seed,
		TimeoutSeconds:      row.TimeoutSeconds,
		ReasoningEffort:     row.ReasoningEffort,
		StopSequences:       nonNilSlice(stops),
		ExtraFields:         extra,
		SupportsVision:      row.SupportsVision,
		SupportsTools:       row.SupportsTools,
		SupportsReasoning:   row.SupportsReasoning,
		ImageDetail:         row.ImageDetail,
		CreatedAt:           row.CreatedAt,
		UpdatedAt:           row.UpdatedAt,
	}

	if row.ProviderID != nil && *row.ProviderID != "" {
		m.ProviderID = *row.ProviderID
		if prov, ok := provMap[*row.ProviderID]; ok {
			m.ProviderName = prov.Name
			m.ProviderEnabled = prov.Enabled
			m.Provider = prov.Protocol
			m.BaseURL = prov.BaseURL
			m.APIKey = prov.APIKey
			m.APIKeyMask = prov.APIKeyMask
			m.HasAPIKey = prov.HasAPIKey
			m.ByAzure = prov.ByAzure
			m.APIVersion = prov.APIVersion
			if m.TimeoutSeconds <= 0 {
				m.TimeoutSeconds = prov.TimeoutSeconds
			}
		} else {
			m.ProviderEnabled = false
		}
	} else if row.APIKeyEnc != "" {
		plainKey, err := r.box.Decrypt(row.APIKeyEnc)
		if err != nil {
			return domain.ModelProfile{}, err
		}
		m.APIKey = plainKey
	}
	return m, nil
}

func nonNilSlice(s []string) []string {
	if s == nil {
		return []string{}
	}
	return s
}

func f32ToF64Ptr(p *float32) *float64 {
	if p == nil {
		return nil
	}
	v := float64(*p)
	return &v
}

func f64ToF32Ptr(p *float64) *float32 {
	if p == nil {
		return nil
	}
	v := float32(*p)
	return &v
}
