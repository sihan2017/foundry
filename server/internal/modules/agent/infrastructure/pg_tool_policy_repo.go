package infrastructure

import (
	"context"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"
)

type toolPolicyRow struct {
	TenantID       string    `gorm:"column:tenant_id;primaryKey"`
	ToolName       string    `gorm:"column:tool_name;primaryKey"`
	RequireConfirm bool      `gorm:"column:require_confirm"`
	UpdatedBy      string    `gorm:"column:updated_by"`
	UpdatedAt      time.Time `gorm:"column:updated_at"`
}

func (toolPolicyRow) TableName() string {
	return "sys_agent_tool_policies"
}

type PgToolPolicyRepository struct {
	db *gorm.DB
}

func NewPgToolPolicyRepository(db *gorm.DB) *PgToolPolicyRepository {
	return &PgToolPolicyRepository{db: db}
}

func (r *PgToolPolicyRepository) ListToolPolicies(ctx context.Context, tenantID string) ([]domain.ToolPolicy, error) {
	var rows []toolPolicyRow
	if err := r.db.WithContext(ctx).
		Where("tenant_id = ?", tenantID).
		Order("tool_name ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.ToolPolicy, 0, len(rows))
	for _, row := range rows {
		out = append(out, domain.ToolPolicy{
			TenantID:       row.TenantID,
			ToolName:       row.ToolName,
			RequireConfirm: row.RequireConfirm,
			UpdatedBy:      row.UpdatedBy,
			UpdatedAt:      row.UpdatedAt,
		})
	}
	return out, nil
}

func (r *PgToolPolicyRepository) UpsertToolPolicy(ctx context.Context, policy domain.ToolPolicy) error {
	row := toolPolicyRow{
		TenantID:       policy.TenantID,
		ToolName:       policy.ToolName,
		RequireConfirm: policy.RequireConfirm,
		UpdatedBy:      policy.UpdatedBy,
		UpdatedAt:      policy.UpdatedAt,
	}
	if row.UpdatedAt.IsZero() {
		row.UpdatedAt = time.Now().UTC()
	}
	return r.db.WithContext(ctx).
		Clauses(clause.OnConflict{
			Columns:   []clause.Column{{Name: "tenant_id"}, {Name: "tool_name"}},
			DoUpdates: clause.AssignmentColumns([]string{"require_confirm", "updated_by", "updated_at"}),
		}).
		Create(&row).Error
}
