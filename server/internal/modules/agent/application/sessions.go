package application

import (
	"context"
	"encoding/json"
	"fmt"
	"strings"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/events"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

const planToolName = "update_execution_plan"

type SessionDetail struct {
	Session   domain.Session          `json:"session"`
	Messages  []domain.SessionMessage `json:"messages"`
	ActiveRun bool                    `json:"active_run"`
}

type CreateSessionInput struct {
	Title         string `json:"title,omitempty"`
	ModelID       string `json:"model_id,omitempty"`
	ExecutionMode string `json:"execution_mode,omitempty"` // plan | direct
}

type UpdateSessionInput struct {
	Title         *string `json:"title,omitempty"`
	ModelID       *string `json:"model_id,omitempty"`
	ExecutionMode *string `json:"execution_mode,omitempty"`
}

type activeRun struct {
	sessionID   string
	messageID   string
	cancel      context.CancelFunc
	mu          sync.Mutex
	subscribers map[chan StreamEvent]struct{}
	closed      bool
}

func newActiveRun(sessionID, messageID string, cancel context.CancelFunc) *activeRun {
	return &activeRun{
		sessionID:   sessionID,
		messageID:   messageID,
		cancel:      cancel,
		subscribers: make(map[chan StreamEvent]struct{}),
	}
}

func (r *activeRun) subscribe() (<-chan StreamEvent, func()) {
	ch := make(chan StreamEvent, 256)
	r.mu.Lock()
	if r.closed {
		close(ch)
		r.mu.Unlock()
		return ch, func() {}
	}
	r.subscribers[ch] = struct{}{}
	r.mu.Unlock()

	unsub := func() {
		r.mu.Lock()
		if _, ok := r.subscribers[ch]; ok {
			delete(r.subscribers, ch)
			close(ch)
		}
		r.mu.Unlock()
	}
	return ch, unsub
}

func (r *activeRun) publish(ev StreamEvent) {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return
	}
	for ch := range r.subscribers {
		select {
		case ch <- ev:
		default:
			// drop oldest if subscriber is slow so background run never blocks
		}
	}
}

func (r *activeRun) finish() {
	r.mu.Lock()
	defer r.mu.Unlock()
	if r.closed {
		return
	}
	r.closed = true
	for ch := range r.subscribers {
		close(ch)
		delete(r.subscribers, ch)
	}
}

// ---------- Session CRUD ----------

func (s *Service) ListSessions(ctx context.Context, p principal.Principal, limit int) ([]domain.Session, error) {
	if s.sessionRepo == nil {
		return []domain.Session{}, nil
	}
	items, err := s.sessionRepo.ListSessions(ctx, p.EffectiveTenant(), p.ID, limit)
	if err != nil {
		return nil, err
	}
	s.mu.Lock()
	defer s.mu.Unlock()
	for i := range items {
		if _, running := s.runs[items[i].ID]; running {
			items[i].Status = "running"
		} else if items[i].Status == "running" {
			// Stale running status from a previous server restart.
			items[i].Status = "idle"
		}
	}
	return items, nil
}

func (s *Service) CreateSession(ctx context.Context, p principal.Principal, in CreateSessionInput) (*domain.Session, error) {
	if s.sessionRepo == nil {
		return nil, apperr.Internal("session repository unavailable", nil)
	}
	title := strings.TrimSpace(in.Title)
	if title == "" {
		title = "新对话"
	}
	mode := normalizeExecutionMode(in.ExecutionMode)
	now := time.Now().UTC()
	sess := &domain.Session{
		ID:            uuid.NewString(),
		TenantID:      p.EffectiveTenant(),
		UserID:        p.ID,
		Title:         truncateRunes(title, 60),
		ModelID:       strings.TrimSpace(in.ModelID),
		ExecutionMode: mode,
		Status:        "idle",
		CreatedAt:     now,
		UpdatedAt:     now,
	}
	if err := s.sessionRepo.CreateSession(ctx, sess); err != nil {
		return nil, err
	}
	return sess, nil
}

func (s *Service) GetSessionDetail(ctx context.Context, p principal.Principal, sessionID string) (*SessionDetail, error) {
	if s.sessionRepo == nil {
		return nil, apperr.Internal("session repository unavailable", nil)
	}
	sess, err := s.sessionRepo.GetSession(ctx, p.EffectiveTenant(), p.ID, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, apperr.NotFound("未找到对应的对话会话")
	}
	msgs, err := s.sessionRepo.ListMessages(ctx, p.EffectiveTenant(), sessionID)
	if err != nil {
		return nil, err
	}
	// Sync latest persisted pending action statuses onto messages.
	if actions, err := s.sessionRepo.ListPendingActionsBySession(ctx, p.EffectiveTenant(), sessionID); err == nil && len(actions) > 0 {
		byID := make(map[string]domain.PendingAction, len(actions))
		for _, a := range actions {
			byID[a.ID] = a
		}
		for i := range msgs {
			for j := range msgs[i].PendingActions {
				if latest, ok := byID[msgs[i].PendingActions[j].ID]; ok {
					msgs[i].PendingActions[j] = latest
				}
			}
		}
	}

	s.mu.Lock()
	_, active := s.runs[sessionID]
	s.mu.Unlock()
	if active {
		sess.Status = "running"
	} else if sess.Status == "running" {
		sess.Status = "idle"
	}

	return &SessionDetail{
		Session:   *sess,
		Messages:  msgs,
		ActiveRun: active,
	}, nil
}

func (s *Service) UpdateSession(ctx context.Context, p principal.Principal, sessionID string, in UpdateSessionInput) (*domain.Session, error) {
	if s.sessionRepo == nil {
		return nil, apperr.Internal("session repository unavailable", nil)
	}
	sess, err := s.sessionRepo.GetSession(ctx, p.EffectiveTenant(), p.ID, sessionID)
	if err != nil {
		return nil, err
	}
	if sess == nil {
		return nil, apperr.NotFound("未找到对应的对话会话")
	}
	if in.Title != nil {
		if t := strings.TrimSpace(*in.Title); t != "" {
			sess.Title = truncateRunes(t, 60)
		}
	}
	if in.ModelID != nil {
		sess.ModelID = strings.TrimSpace(*in.ModelID)
	}
	if in.ExecutionMode != nil {
		sess.ExecutionMode = normalizeExecutionMode(*in.ExecutionMode)
	}
	if err := s.sessionRepo.UpdateSession(ctx, sess); err != nil {
		return nil, err
	}
	return sess, nil
}

func (s *Service) DeleteSession(ctx context.Context, p principal.Principal, sessionID string) error {
	if s.sessionRepo == nil {
		return apperr.Internal("session repository unavailable", nil)
	}
	_ = s.CancelSessionRun(ctx, p, sessionID)
	return s.sessionRepo.DeleteSession(ctx, p.EffectiveTenant(), p.ID, sessionID)
}

func (s *Service) SubscribeSessionStream(ctx context.Context, p principal.Principal, sessionID string) (<-chan StreamEvent, func(), bool, error) {
	if s.sessionRepo != nil {
		sess, err := s.sessionRepo.GetSession(ctx, p.EffectiveTenant(), p.ID, sessionID)
		if err != nil {
			return nil, nil, false, err
		}
		if sess == nil {
			return nil, nil, false, apperr.NotFound("未找到对应的对话会话")
		}
	}
	s.mu.Lock()
	run, ok := s.runs[sessionID]
	s.mu.Unlock()
	if !ok {
		return nil, func() {}, false, nil
	}
	ch, unsub := run.subscribe()
	return ch, unsub, true, nil
}

func (s *Service) cancelLocalRun(sessionID string) {
	s.mu.Lock()
	run, ok := s.runs[sessionID]
	s.mu.Unlock()
	if ok && run.cancel != nil {
		run.cancel()
	}
}

func (s *Service) CancelSessionRun(ctx context.Context, p principal.Principal, sessionID string) error {
	if s.sessionRepo != nil {
		sess, err := s.sessionRepo.GetSession(ctx, p.EffectiveTenant(), p.ID, sessionID)
		if err != nil {
			return err
		}
		if sess == nil {
			return apperr.NotFound("未找到对应的对话会话")
		}
	}
	s.cancelLocalRun(sessionID)
	if s.bus != nil {
		if evt, err := events.New("agent.run.cancel", p.EffectiveTenant(), map[string]string{"session_id": sessionID}); err == nil {
			_ = s.bus.Publish(ctx, evt)
		}
	}
	return nil
}

// ---------- Detached Background Chat Execution ----------

type BackgroundRunHandle struct {
	Session      domain.Session
	UserMessage  domain.SessionMessage
	AssistantMsg domain.SessionMessage
	Events       <-chan StreamEvent
	Unsubscribe  func()
}

func (s *Service) StartBackgroundChat(ctx context.Context, p principal.Principal, in ChatInput) (*BackgroundRunHandle, error) {
	msg := strings.TrimSpace(in.Message)
	if msg == "" && len(in.Images) == 0 && len(in.Files) == 0 {
		return nil, apperr.Validation("请输入对话内容或上传附件")
	}

	tid := p.EffectiveTenant()
	mode := normalizeExecutionMode(in.ExecutionMode)

	var sess *domain.Session
	if s.sessionRepo != nil {
		if sid := strings.TrimSpace(in.SessionID); sid != "" {
			var err error
			sess, err = s.sessionRepo.GetSession(ctx, tid, p.ID, sid)
			if err != nil {
				return nil, err
			}
			if sess == nil {
				return nil, apperr.NotFound("未找到对应的对话会话")
			}
		} else {
			titleSource := msg
			if titleSource == "" && len(in.Files) > 0 {
				titleSource = in.Files[0].Name
			}
			if titleSource == "" {
				titleSource = "图片分析"
			}
			var err error
			sess, err = s.CreateSession(ctx, p, CreateSessionInput{
				Title:         deriveSessionTitle(titleSource),
				ModelID:       in.ModelID,
				ExecutionMode: mode,
			})
			if err != nil {
				return nil, err
			}
		}
	} else {
		sid := strings.TrimSpace(in.SessionID)
		if sid == "" {
			sid = uuid.NewString()
		}
		sess = &domain.Session{
			ID:            sid,
			TenantID:      tid,
			UserID:        p.ID,
			Title:         deriveSessionTitle(msg),
			ModelID:       in.ModelID,
			ExecutionMode: mode,
			Status:        "running",
		}
	}

	if in.ExecutionMode == "" && sess.ExecutionMode != "" {
		mode = normalizeExecutionMode(sess.ExecutionMode)
	}
	sess.ExecutionMode = mode
	if in.ModelID != "" {
		sess.ModelID = in.ModelID
	}
	if sess.Title == "新对话" && msg != "" {
		sess.Title = deriveSessionTitle(msg)
	}

	// Ensure only one active background run per session.
	runCtx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	assistantMsgID := uuid.NewString()
	run := newActiveRun(sess.ID, assistantMsgID, cancel)

	s.mu.Lock()
	if _, busy := s.runs[sess.ID]; busy {
		s.mu.Unlock()
		cancel()
		return nil, apperr.Conflict("当前会话正在后台执行中，请等待完成或先点击停止")
	}
	s.runs[sess.ID] = run
	s.mu.Unlock()

	now := time.Now().UTC()
	seq := 1
	if s.sessionRepo != nil {
		if nextSeq, err := s.sessionRepo.NextMessageSeq(ctx, sess.ID); err == nil {
			seq = nextSeq
		}
	}

	displayUserContent := msg
	if displayUserContent == "" {
		if len(in.Images) > 0 {
			displayUserContent = "（发送了图片）"
		} else {
			displayUserContent = "（发送了附件）"
		}
	}

	userMsg := domain.SessionMessage{
		ID:        uuid.NewString(),
		SessionID: sess.ID,
		TenantID:  tid,
		Seq:       seq,
		Role:      domain.RoleUser,
		Content:   displayUserContent,
		Status:    "done",
		Images:    in.Images,
		Files:     in.Files,
		CreatedAt: now,
		UpdatedAt: now,
	}
	assistantMsg := domain.SessionMessage{
		ID:        assistantMsgID,
		SessionID: sess.ID,
		TenantID:  tid,
		Seq:       seq + 1,
		Role:      domain.RoleAssistant,
		Content:   "",
		Status:    "streaming",
		CreatedAt: now,
		UpdatedAt: now,
	}

	sess.Status = "running"
	sess.LastError = ""
	if s.sessionRepo != nil {
		claimed, err := s.sessionRepo.ClaimSessionRun(ctx, tid, sess.ID)
		if err != nil {
			s.cleanupRun(sess.ID, run, cancel)
			return nil, err
		}
		if !claimed {
			s.cleanupRun(sess.ID, run, cancel)
			return nil, apperr.Conflict("当前会话正在后台执行中，请等待完成或先点击停止")
		}
		if err := s.sessionRepo.CreateMessage(ctx, &userMsg); err != nil {
			s.cleanupRun(sess.ID, run, cancel)
			return nil, err
		}
		if err := s.sessionRepo.CreateMessage(ctx, &assistantMsg); err != nil {
			s.cleanupRun(sess.ID, run, cancel)
			return nil, err
		}
		_ = s.sessionRepo.UpdateSession(ctx, sess)
	}

	ch, unsub := run.subscribe()

	// Emit initial session metadata immediately so caller knows session_id & message_id.
	run.publish(StreamEvent{
		Type:          "session",
		SessionID:     sess.ID,
		MessageID:     assistantMsg.ID,
		Title:         sess.Title,
		ExecutionMode: sess.ExecutionMode,
	})

	// Copy input with resolved session & mode and run detached in background.
	bgInput := in
	bgInput.SessionID = sess.ID
	bgInput.ExecutionMode = mode
	sessSnapshot := *sess
	assistantSnapshot := assistantMsg

	go s.executeBackgroundRun(runCtx, cancel, run, p, bgInput, sessSnapshot, assistantSnapshot)

	return &BackgroundRunHandle{
		Session:      *sess,
		UserMessage:  userMsg,
		AssistantMsg: assistantMsg,
		Events:       ch,
		Unsubscribe:  unsub,
	}, nil
}

func (s *Service) cleanupRun(sessionID string, run *activeRun, cancel context.CancelFunc) {
	cancel()
	run.finish()
	s.mu.Lock()
	if cur, ok := s.runs[sessionID]; ok && cur == run {
		delete(s.runs, sessionID)
	}
	s.mu.Unlock()
}

// startContinuationAfterAction resumes the assistant in the background after
// the user approves a pending write action so multi-step plans and follow-up
// queries complete automatically without requiring another manual prompt.
func (s *Service) startContinuationAfterAction(
	ctx context.Context,
	p principal.Principal,
	act domain.PendingAction,
	toolTitle string,
	result string,
) (string, error) {
	if s.sessionRepo == nil || act.SessionID == "" {
		return "", nil
	}
	tid := p.EffectiveTenant()
	sess, err := s.sessionRepo.GetSession(ctx, tid, p.ID, act.SessionID)
	if err != nil || sess == nil {
		return "", err
	}

	runCtx, cancel := context.WithTimeout(context.Background(), 10*time.Minute)
	assistantMsgID := uuid.NewString()
	run := newActiveRun(sess.ID, assistantMsgID, cancel)

	s.mu.Lock()
	if _, busy := s.runs[sess.ID]; busy {
		s.mu.Unlock()
		cancel()
		return "", nil
	}
	s.runs[sess.ID] = run
	s.mu.Unlock()

	now := time.Now().UTC()
	seq := 1
	if nextSeq, err := s.sessionRepo.NextMessageSeq(ctx, sess.ID); err == nil {
		seq = nextSeq
	}
	assistantMsg := domain.SessionMessage{
		ID:        assistantMsgID,
		SessionID: sess.ID,
		TenantID:  tid,
		Seq:       seq,
		Role:      domain.RoleAssistant,
		Content:   "",
		Status:    "streaming",
		CreatedAt: now,
		UpdatedAt: now,
	}
	sess.Status = "running"
	sess.LastError = ""
	claimed, err := s.sessionRepo.ClaimSessionRun(ctx, tid, sess.ID)
	if err != nil || !claimed {
		s.cleanupRun(sess.ID, run, cancel)
		return "", err
	}
	if err := s.sessionRepo.CreateMessage(ctx, &assistantMsg); err != nil {
		s.cleanupRun(sess.ID, run, cancel)
		return "", err
	}
	_ = s.sessionRepo.UpdateSession(ctx, sess)

	label := strings.TrimSpace(toolTitle)
	if label == "" {
		label = act.ToolName
	}
	followUpPrompt := fmt.Sprintf(
		"用户已人工确认并成功执行「%s」，实际返回结果如下：\n%s\n\n请基于该执行结果，自动继续完成用户原请求中尚未执行的后续步骤（例如后续查询、核对或下一步操作）；若用户原请求已全部完成，请直接用简洁清晰的中文 Markdown 给出最终汇总（无需重复调用同一写操作）。",
		label,
		strings.TrimSpace(result),
	)

	bgInput := ChatInput{
		SessionID:     sess.ID,
		Message:       followUpPrompt,
		ModelID:       sess.ModelID,
		ExecutionMode: normalizeExecutionMode(sess.ExecutionMode),
	}
	sessSnapshot := *sess
	assistantSnapshot := assistantMsg

	go s.executeBackgroundRun(runCtx, cancel, run, p, bgInput, sessSnapshot, assistantSnapshot)
	return assistantMsgID, nil
}

func (s *Service) executeBackgroundRun(
	ctx context.Context,
	cancel context.CancelFunc,
	run *activeRun,
	p principal.Principal,
	in ChatInput,
	sess domain.Session,
	assistantMsg domain.SessionMessage,
) {
	defer s.cleanupRun(sess.ID, run, cancel)

	var lastFlush time.Time
	flushNow := func(force bool) {
		if s.sessionRepo == nil {
			return
		}
		if !force && time.Since(lastFlush) < 400*time.Millisecond {
			return
		}
		lastFlush = time.Now()
		saveCtx, saveCancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer saveCancel()
		_ = s.sessionRepo.UpdateMessage(saveCtx, &assistantMsg)
	}

	emit := func(ev StreamEvent) {
		ev.SessionID = sess.ID
		ev.MessageID = assistantMsg.ID
		switch ev.Type {
		case "meta":
			if ev.Model != "" {
				assistantMsg.ModelName = ev.Model
			}
			if ev.FallbackUsed {
				assistantMsg.FallbackUsed = true
			}
		case "reasoning":
			assistantMsg.Reasoning += ev.Delta
			flushNow(false)
		case "content":
			assistantMsg.Content += ev.Delta
			flushNow(false)
		case "plan_update":
			assistantMsg.Plan = ev.Plan
			sess.Plan = ev.Plan
			flushNow(true)
			if s.sessionRepo != nil {
				saveCtx, saveCancel := context.WithTimeout(context.Background(), 5*time.Second)
				_ = s.sessionRepo.UpdateSession(saveCtx, &sess)
				saveCancel()
			}
		case "tool_start":
			assistantMsg.ToolCalls = append(assistantMsg.ToolCalls, domain.ToolCallTrace{
				ToolName:     ev.ToolName,
				ToolTitle:    ev.ToolTitle,
				ToolCategory: ev.ToolCategory,
				Status:       "running",
			})
			flushNow(true)
		case "tool_end":
			if ev.ToolCall != nil {
				replaced := false
				for i := range assistantMsg.ToolCalls {
					if assistantMsg.ToolCalls[i].ToolName == ev.ToolCall.ToolName && assistantMsg.ToolCalls[i].Status == "running" {
						assistantMsg.ToolCalls[i] = *ev.ToolCall
						replaced = true
						break
					}
				}
				if !replaced {
					assistantMsg.ToolCalls = append(assistantMsg.ToolCalls, *ev.ToolCall)
				}
			}
			flushNow(true)
		case "pending_action":
			if ev.PendingAction != nil {
				assistantMsg.PendingActions = append(assistantMsg.PendingActions, *ev.PendingAction)
			}
			flushNow(true)
		}
		run.publish(ev)
	}

	res, err := s.runAgentLoop(ctx, p, in, assistantMsg.ID, emit)

	saveCtx, saveCancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer saveCancel()

	if err != nil {
		if ctx.Err() == context.Canceled {
			assistantMsg.Status = "cancelled"
			if strings.TrimSpace(assistantMsg.Content) == "" {
				assistantMsg.Content = "（已手动停止生成）"
			}
			sess.Status = "idle"
			if s.sessionRepo != nil {
				_ = s.sessionRepo.UpdateMessage(saveCtx, &assistantMsg)
				_ = s.sessionRepo.UpdateSession(saveCtx, &sess)
			}
			run.publish(StreamEvent{
				Type:      "error",
				SessionID: sess.ID,
				MessageID: assistantMsg.ID,
				Message:   "已停止生成",
			})
			return
		}

		msg := err.Error()
		if appErr, ok := err.(*apperr.AppError); ok && appErr.Message != "" {
			msg = appErr.Message
		}
		assistantMsg.Status = "error"
		if strings.TrimSpace(assistantMsg.Content) == "" {
			assistantMsg.Content = msg
		}
		sess.Status = "failed"
		sess.LastError = msg
		if s.sessionRepo != nil {
			_ = s.sessionRepo.UpdateMessage(saveCtx, &assistantMsg)
			_ = s.sessionRepo.UpdateSession(saveCtx, &sess)
		}
		run.publish(StreamEvent{
			Type:      "error",
			SessionID: sess.ID,
			MessageID: assistantMsg.ID,
			Message:   msg,
		})
		return
	}

	assistantMsg.Status = "done"
	if strings.TrimSpace(assistantMsg.Content) == "" {
		assistantMsg.Content = res.Reply
	}
	if res.ActiveModel != "" {
		assistantMsg.ModelName = res.ActiveModel
	}
	assistantMsg.FallbackUsed = res.FallbackUsed
	if len(res.ToolCalls) > 0 {
		assistantMsg.ToolCalls = res.ToolCalls
	}
	if len(res.PendingActions) > 0 {
		acts := make([]domain.PendingAction, 0, len(res.PendingActions))
		for _, a := range res.PendingActions {
			if a != nil {
				acts = append(acts, *a)
			}
		}
		assistantMsg.PendingActions = acts
		sess.Status = "awaiting_approval"
	} else {
		sess.Status = "idle"
	}

	// Mark any still-in-progress plan steps as done when final reply succeeded.
	if len(assistantMsg.Plan) > 0 && len(res.PendingActions) == 0 {
		for i := range assistantMsg.Plan {
			if assistantMsg.Plan[i].Status == "in_progress" || assistantMsg.Plan[i].Status == "pending" {
				assistantMsg.Plan[i].Status = "done"
			}
		}
		sess.Plan = assistantMsg.Plan
		run.publish(StreamEvent{
			Type:      "plan_update",
			SessionID: sess.ID,
			MessageID: assistantMsg.ID,
			Plan:      assistantMsg.Plan,
		})
	}

	if s.sessionRepo != nil {
		_ = s.sessionRepo.UpdateMessage(saveCtx, &assistantMsg)
		_ = s.sessionRepo.UpdateSession(saveCtx, &sess)
	}

	run.publish(StreamEvent{
		Type:      "done",
		SessionID: sess.ID,
		MessageID: assistantMsg.ID,
		Result:    res,
	})
}

func normalizeExecutionMode(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "direct", "fast":
		return "direct"
	default:
		return "plan"
	}
}

func deriveSessionTitle(text string) string {
	cleaned := strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(text, "\n", " "), "\r", " "))
	if cleaned == "" {
		return "新对话"
	}
	return truncateRunes(cleaned, 24)
}

func buildPlanMetaTool() domain.ToolDef {
	return domain.ToolDef{
		Name:        planToolName,
		Title:       "制定与更新执行计划",
		Description: "在计划执行模式下，先拆解 2~5 步简洁中文执行计划并实时更新每一步的状态（pending / in_progress / done / failed）。",
		Category:    "system",
		RiskLevel:   domain.RiskRead,
		Parameters: map[string]domain.ParamSpec{
			"steps_json": {
				Type:        "string",
				Description: `JSON 数组字符串，例如 [{"id":"1","title":"查询组织概览","status":"in_progress"},{"id":"2","title":"汇总分析结果","status":"pending"}]`,
				Required:    true,
			},
		},
	}
}

func parsePlanSteps(args map[string]any) ([]domain.PlanStep, error) {
	if args == nil {
		return nil, fmt.Errorf("missing steps_json")
	}
	var rawBytes []byte
	if s, ok := args["steps_json"].(string); ok && strings.TrimSpace(s) != "" {
		rawBytes = []byte(s)
	} else if v, ok := args["steps"]; ok && v != nil {
		if s, ok := v.(string); ok {
			rawBytes = []byte(s)
		} else {
			b, err := json.Marshal(v)
			if err != nil {
				return nil, err
			}
			rawBytes = b
		}
	} else {
		return nil, fmt.Errorf("steps_json is required")
	}

	var steps []domain.PlanStep
	if err := json.Unmarshal(rawBytes, &steps); err != nil {
		return nil, err
	}
	if len(steps) == 0 {
		return nil, fmt.Errorf("plan steps cannot be empty")
	}
	for i := range steps {
		if strings.TrimSpace(steps[i].ID) == "" {
			steps[i].ID = fmt.Sprintf("%d", i+1)
		}
		steps[i].Title = strings.TrimSpace(steps[i].Title)
		switch strings.ToLower(strings.TrimSpace(steps[i].Status)) {
		case "in_progress", "done", "failed":
			steps[i].Status = strings.ToLower(strings.TrimSpace(steps[i].Status))
		default:
			steps[i].Status = "pending"
		}
	}
	return steps, nil
}
