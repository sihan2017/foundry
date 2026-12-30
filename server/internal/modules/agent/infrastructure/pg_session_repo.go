package infrastructure

import (
	"context"
	"encoding/json"
	"errors"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"gorm.io/gorm"
)

type sessionRow struct {
	ID            string    `gorm:"column:id;primaryKey"`
	TenantID      string    `gorm:"column:tenant_id"`
	UserID        string    `gorm:"column:user_id"`
	Title         string    `gorm:"column:title"`
	ModelID       string    `gorm:"column:model_id"`
	ExecutionMode string    `gorm:"column:execution_mode"`
	Status        string    `gorm:"column:status"`
	PlanJSON      []byte    `gorm:"column:plan_json;type:jsonb"`
	LastError     string    `gorm:"column:last_error"`
	CreatedAt     time.Time `gorm:"column:created_at"`
	UpdatedAt     time.Time `gorm:"column:updated_at"`
}

func (sessionRow) TableName() string { return "sys_agent_sessions" }

type sessionMessageRow struct {
	ID                 string    `gorm:"column:id;primaryKey"`
	SessionID          string    `gorm:"column:session_id"`
	TenantID           string    `gorm:"column:tenant_id"`
	Seq                int       `gorm:"column:seq"`
	Role               string    `gorm:"column:role"`
	Content            string    `gorm:"column:content"`
	Reasoning          string    `gorm:"column:reasoning"`
	ModelName          string    `gorm:"column:model_name"`
	FallbackUsed       bool      `gorm:"column:fallback_used"`
	Status             string    `gorm:"column:status"`
	ImagesJSON         []byte    `gorm:"column:images_json;type:jsonb"`
	FilesJSON          []byte    `gorm:"column:files_json;type:jsonb"`
	ToolCallsJSON      []byte    `gorm:"column:tool_calls_json;type:jsonb"`
	PendingActionsJSON []byte    `gorm:"column:pending_actions_json;type:jsonb"`
	PlanJSON           []byte    `gorm:"column:plan_json;type:jsonb"`
	CreatedAt          time.Time `gorm:"column:created_at"`
	UpdatedAt          time.Time `gorm:"column:updated_at"`
}

func (sessionMessageRow) TableName() string { return "sys_agent_messages" }

type pendingActionRow struct {
	ID          string    `gorm:"column:id;primaryKey"`
	TenantID    string    `gorm:"column:tenant_id"`
	UserID      string    `gorm:"column:user_id"`
	SessionID   string    `gorm:"column:session_id"`
	MessageID   string    `gorm:"column:message_id"`
	ToolName    string    `gorm:"column:tool_name"`
	Title       string    `gorm:"column:title"`
	Description string    `gorm:"column:description"`
	ArgsJSON    []byte    `gorm:"column:args_json;type:jsonb"`
	Status      string    `gorm:"column:status"`
	Result      string    `gorm:"column:result"`
	CreatedAt   time.Time `gorm:"column:created_at"`
	UpdatedAt   time.Time `gorm:"column:updated_at"`
}

func (pendingActionRow) TableName() string { return "sys_agent_pending_actions" }

type PgSessionRepository struct {
	db *gorm.DB
}

func NewPgSessionRepository(db *gorm.DB) *PgSessionRepository {
	return &PgSessionRepository{db: db}
}

func (r *PgSessionRepository) ListSessions(ctx context.Context, tenantID, userID string, limit int) ([]domain.Session, error) {
	if limit <= 0 || limit > 100 {
		limit = 50
	}
	var rows []sessionRow
	if err := r.db.WithContext(ctx).
		Where("tenant_id = ? AND user_id = ?", tenantID, userID).
		Order("updated_at DESC").
		Limit(limit).
		Find(&rows).Error; err != nil {
		return nil, err
	}

	type countRow struct {
		SessionID string `gorm:"column:session_id"`
		Cnt       int    `gorm:"column:cnt"`
	}
	counts := make(map[string]int, len(rows))
	if len(rows) > 0 {
		ids := make([]string, len(rows))
		for i, row := range rows {
			ids[i] = row.ID
		}
		var cntRows []countRow
		_ = r.db.WithContext(ctx).
			Model(&sessionMessageRow{}).
			Select("session_id, COUNT(*) AS cnt").
			Where("session_id IN ?", ids).
			Group("session_id").
			Scan(&cntRows).Error
		for _, c := range cntRows {
			counts[c.SessionID] = c.Cnt
		}
	}

	out := make([]domain.Session, 0, len(rows))
	for _, row := range rows {
		s := rowToSession(row)
		s.MessageCount = counts[row.ID]
		out = append(out, s)
	}
	return out, nil
}

func (r *PgSessionRepository) GetSession(ctx context.Context, tenantID, userID, sessionID string) (*domain.Session, error) {
	var row sessionRow
	err := r.db.WithContext(ctx).
		Where("tenant_id = ? AND user_id = ? AND id = ?", tenantID, userID, sessionID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	s := rowToSession(row)
	return &s, nil
}

func (r *PgSessionRepository) CreateSession(ctx context.Context, sess *domain.Session) error {
	row := sessionToRow(sess)
	return r.db.WithContext(ctx).Create(&row).Error
}

func (r *PgSessionRepository) UpdateSession(ctx context.Context, sess *domain.Session) error {
	planBytes := marshalJSONDefault(sess.Plan, "[]")
	return r.db.WithContext(ctx).
		Model(&sessionRow{}).
		Where("id = ? AND tenant_id = ?", sess.ID, sess.TenantID).
		Updates(map[string]any{
			"title":          sess.Title,
			"model_id":       sess.ModelID,
			"execution_mode": sess.ExecutionMode,
			"status":         sess.Status,
			"plan_json":      planBytes,
			"last_error":     sess.LastError,
			"updated_at":     time.Now().UTC(),
		}).Error
}

func (r *PgSessionRepository) DeleteSession(ctx context.Context, tenantID, userID, sessionID string) error {
	return r.db.WithContext(ctx).
		Where("tenant_id = ? AND user_id = ? AND id = ?", tenantID, userID, sessionID).
		Delete(&sessionRow{}).Error
}

func (r *PgSessionRepository) ListMessages(ctx context.Context, tenantID, sessionID string) ([]domain.SessionMessage, error) {
	var rows []sessionMessageRow
	if err := r.db.WithContext(ctx).
		Where("tenant_id = ? AND session_id = ?", tenantID, sessionID).
		Order("seq ASC, created_at ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.SessionMessage, 0, len(rows))
	for _, row := range rows {
		out = append(out, rowToMessage(row))
	}
	return out, nil
}

func (r *PgSessionRepository) NextMessageSeq(ctx context.Context, sessionID string) (int, error) {
	var maxSeq int
	err := r.db.WithContext(ctx).
		Model(&sessionMessageRow{}).
		Select("COALESCE(MAX(seq), 0)").
		Where("session_id = ?", sessionID).
		Scan(&maxSeq).Error
	if err != nil {
		return 0, err
	}
	return maxSeq + 1, nil
}

func (r *PgSessionRepository) CreateMessage(ctx context.Context, msg *domain.SessionMessage) error {
	row := messageToRow(msg)
	return r.db.WithContext(ctx).Create(&row).Error
}

func (r *PgSessionRepository) UpdateMessage(ctx context.Context, msg *domain.SessionMessage) error {
	return r.db.WithContext(ctx).
		Model(&sessionMessageRow{}).
		Where("id = ?", msg.ID).
		Updates(map[string]any{
			"content":              msg.Content,
			"reasoning":            msg.Reasoning,
			"model_name":           msg.ModelName,
			"fallback_used":        msg.FallbackUsed,
			"status":               msg.Status,
			"tool_calls_json":      marshalJSONDefault(msg.ToolCalls, "[]"),
			"pending_actions_json": marshalJSONDefault(msg.PendingActions, "[]"),
			"plan_json":            marshalJSONDefault(msg.Plan, "[]"),
			"updated_at":           time.Now().UTC(),
		}).Error
}

func (r *PgSessionRepository) CreatePendingAction(ctx context.Context, act *domain.PendingAction) error {
	now := time.Now().UTC()
	if act.CreatedAt.IsZero() {
		act.CreatedAt = now
	}
	row := pendingActionRow{
		ID:          act.ID,
		TenantID:    act.TenantID,
		UserID:      act.UserID,
		SessionID:   act.SessionID,
		MessageID:   act.MessageID,
		ToolName:    act.ToolName,
		Title:       act.Title,
		Description: act.Description,
		ArgsJSON:    marshalJSONDefault(act.Arguments, "{}"),
		Status:      string(act.Status),
		Result:      act.Result,
		CreatedAt:   act.CreatedAt,
		UpdatedAt:   now,
	}
	return r.db.WithContext(ctx).Create(&row).Error
}

func (r *PgSessionRepository) GetPendingAction(ctx context.Context, tenantID, actionID string) (*domain.PendingAction, error) {
	var row pendingActionRow
	err := r.db.WithContext(ctx).
		Where("tenant_id = ? AND id = ?", tenantID, actionID).
		First(&row).Error
	if errors.Is(err, gorm.ErrRecordNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, err
	}
	act := rowToPendingAction(row)
	return &act, nil
}

func (r *PgSessionRepository) UpdatePendingAction(ctx context.Context, act *domain.PendingAction) error {
	return r.db.WithContext(ctx).
		Model(&pendingActionRow{}).
		Where("id = ? AND tenant_id = ?", act.ID, act.TenantID).
		Updates(map[string]any{
			"status":     string(act.Status),
			"result":     act.Result,
			"updated_at": time.Now().UTC(),
		}).Error
}

func (r *PgSessionRepository) ClaimPendingAction(ctx context.Context, tenantID, actionID string) (bool, error) {
	res := r.db.WithContext(ctx).
		Model(&pendingActionRow{}).
		Where("id = ? AND tenant_id = ? AND status = ?", actionID, tenantID, string(domain.ActionPending)).
		Updates(map[string]any{
			"status":     string(domain.ActionExecuting),
			"updated_at": time.Now().UTC(),
		})
	return res.RowsAffected == 1, res.Error
}

func (r *PgSessionRepository) ClaimSessionRun(ctx context.Context, tenantID, sessionID string) (bool, error) {
	res := r.db.WithContext(ctx).
		Model(&sessionRow{}).
		Where("id = ? AND tenant_id = ? AND status <> ?", sessionID, tenantID, "running").
		Updates(map[string]any{
			"status":     "running",
			"last_error": "",
			"updated_at": time.Now().UTC(),
		})
	return res.RowsAffected == 1, res.Error
}

func (r *PgSessionRepository) RecoverStaleRuns(ctx context.Context) (int64, error) {
	now := time.Now().UTC()
	var recovered int64
	err := r.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		sessRes := tx.Model(&sessionRow{}).
			Where("status = ?", "running").
			Updates(map[string]any{
				"status":     "failed",
				"last_error": "interrupted by server restart",
				"updated_at": now,
			})
		if sessRes.Error != nil {
			return sessRes.Error
		}
		recovered = sessRes.RowsAffected
		if err := tx.Model(&sessionMessageRow{}).
			Where("status IN ?", []string{"running", "streaming"}).
			Updates(map[string]any{
				"status":     "error",
				"updated_at": now,
			}).Error; err != nil {
			return err
		}
		if err := tx.Model(&pendingActionRow{}).
			Where("status = ?", string(domain.ActionExecuting)).
			Updates(map[string]any{
				"status":     string(domain.ActionPending),
				"updated_at": now,
			}).Error; err != nil {
			return err
		}
		return nil
	})
	return recovered, err
}

func (r *PgSessionRepository) ListPendingActionsBySession(ctx context.Context, tenantID, sessionID string) ([]domain.PendingAction, error) {
	var rows []pendingActionRow
	if err := r.db.WithContext(ctx).
		Where("tenant_id = ? AND session_id = ?", tenantID, sessionID).
		Order("created_at ASC").
		Find(&rows).Error; err != nil {
		return nil, err
	}
	out := make([]domain.PendingAction, 0, len(rows))
	for _, row := range rows {
		out = append(out, rowToPendingAction(row))
	}
	return out, nil
}

func sessionToRow(s *domain.Session) sessionRow {
	now := time.Now().UTC()
	created := s.CreatedAt
	if created.IsZero() {
		created = now
	}
	updated := s.UpdatedAt
	if updated.IsZero() {
		updated = now
	}
	mode := s.ExecutionMode
	if mode == "" {
		mode = "plan"
	}
	status := s.Status
	if status == "" {
		status = "idle"
	}
	return sessionRow{
		ID:            s.ID,
		TenantID:      s.TenantID,
		UserID:        s.UserID,
		Title:         s.Title,
		ModelID:       s.ModelID,
		ExecutionMode: mode,
		Status:        status,
		PlanJSON:      marshalJSONDefault(s.Plan, "[]"),
		LastError:     s.LastError,
		CreatedAt:     created,
		UpdatedAt:     updated,
	}
}

func rowToSession(r sessionRow) domain.Session {
	var plan []domain.PlanStep
	_ = json.Unmarshal(r.PlanJSON, &plan)
	return domain.Session{
		ID:            r.ID,
		TenantID:      r.TenantID,
		UserID:        r.UserID,
		Title:         r.Title,
		ModelID:       r.ModelID,
		ExecutionMode: r.ExecutionMode,
		Status:        r.Status,
		Plan:          plan,
		LastError:     r.LastError,
		CreatedAt:     r.CreatedAt,
		UpdatedAt:     r.UpdatedAt,
	}
}

func messageToRow(m *domain.SessionMessage) sessionMessageRow {
	now := time.Now().UTC()
	created := m.CreatedAt
	if created.IsZero() {
		created = now
	}
	updated := m.UpdatedAt
	if updated.IsZero() {
		updated = now
	}
	status := m.Status
	if status == "" {
		status = "done"
	}
	return sessionMessageRow{
		ID:                 m.ID,
		SessionID:          m.SessionID,
		TenantID:           m.TenantID,
		Seq:                m.Seq,
		Role:               string(m.Role),
		Content:            m.Content,
		Reasoning:          m.Reasoning,
		ModelName:          m.ModelName,
		FallbackUsed:       m.FallbackUsed,
		Status:             status,
		ImagesJSON:         marshalJSONDefault(m.Images, "[]"),
		FilesJSON:          marshalJSONDefault(m.Files, "[]"),
		ToolCallsJSON:      marshalJSONDefault(m.ToolCalls, "[]"),
		PendingActionsJSON: marshalJSONDefault(m.PendingActions, "[]"),
		PlanJSON:           marshalJSONDefault(m.Plan, "[]"),
		CreatedAt:          created,
		UpdatedAt:          updated,
	}
}

func rowToMessage(r sessionMessageRow) domain.SessionMessage {
	var imgs []domain.ImageAttachment
	var files []domain.FileAttachment
	var tools []domain.ToolCallTrace
	var actions []domain.PendingAction
	var plan []domain.PlanStep
	_ = json.Unmarshal(r.ImagesJSON, &imgs)
	_ = json.Unmarshal(r.FilesJSON, &files)
	_ = json.Unmarshal(r.ToolCallsJSON, &tools)
	_ = json.Unmarshal(r.PendingActionsJSON, &actions)
	_ = json.Unmarshal(r.PlanJSON, &plan)
	return domain.SessionMessage{
		ID:             r.ID,
		SessionID:      r.SessionID,
		TenantID:       r.TenantID,
		Seq:            r.Seq,
		Role:           domain.MessageRole(r.Role),
		Content:        r.Content,
		Reasoning:      r.Reasoning,
		ModelName:      r.ModelName,
		FallbackUsed:   r.FallbackUsed,
		Status:         r.Status,
		Images:         imgs,
		Files:          files,
		ToolCalls:      tools,
		PendingActions: actions,
		Plan:           plan,
		CreatedAt:      r.CreatedAt,
		UpdatedAt:      r.UpdatedAt,
	}
}

func rowToPendingAction(r pendingActionRow) domain.PendingAction {
	args := map[string]any{}
	_ = json.Unmarshal(r.ArgsJSON, &args)
	return domain.PendingAction{
		ID:          r.ID,
		TenantID:    r.TenantID,
		UserID:      r.UserID,
		SessionID:   r.SessionID,
		MessageID:   r.MessageID,
		ToolName:    r.ToolName,
		Title:       r.Title,
		Description: r.Description,
		Arguments:   args,
		Status:      domain.ActionStatus(r.Status),
		Result:      r.Result,
		CreatedAt:   r.CreatedAt,
	}
}

func marshalJSONDefault(v any, fallback string) []byte {
	if v == nil {
		return []byte(fallback)
	}
	b, err := json.Marshal(v)
	if err != nil || string(b) == "null" {
		return []byte(fallback)
	}
	return b
}
