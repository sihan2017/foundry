package application

import (
	"bufio"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

// ---------- MCP Servers ----------

func (s *AIConfigService) ListMCPServers(ctx context.Context, p principal.Principal) ([]domain.AIMCPServer, error) {
	items, err := s.aiRepo.ListMCPServers(ctx, p.EffectiveTenant())
	if err != nil {
		return nil, err
	}
	if items == nil {
		items = []domain.AIMCPServer{}
	}
	return items, nil
}

func normalizeMCPAuth(in *SaveMCPServerInput) (authType, header, secret string, err error) {
	authType = strings.ToLower(strings.TrimSpace(in.AuthType))
	if authType == "" {
		authType = domain.MCPAuthNone
	}
	switch authType {
	case domain.MCPAuthNone:
		return authType, "", "", nil
	case domain.MCPAuthBearer:
		header = strings.TrimSpace(in.AuthHeader)
		if header == "" {
			header = "Authorization"
		}
	case domain.MCPAuthAPIKey:
		header = strings.TrimSpace(in.AuthHeader)
		if header == "" {
			header = "X-API-Key"
		}
	default:
		return "", "", "", apperr.Validation("鉴权方式仅支持 none、bearer 或 api_key")
	}
	secret = strings.TrimSpace(in.Secret)
	if strings.ContainsAny(header, "\r\n") {
		return "", "", "", apperr.Validation("鉴权请求头名称不合法")
	}
	return authType, header, secret, nil
}

func validateMCPEndpoint(raw string) (string, error) {
	u := strings.TrimSpace(raw)
	parsed, err := url.Parse(u)
	if err != nil || parsed.Host == "" || (parsed.Scheme != "http" && parsed.Scheme != "https") {
		return "", apperr.Validation("MCP 服务地址必须为合法的 http(s):// URL")
	}
	return u, nil
}

func (s *AIConfigService) CreateMCPServer(ctx context.Context, p principal.Principal, in SaveMCPServerInput) (*domain.AIMCPServer, error) {
	tid := p.EffectiveTenant()
	code := strings.ToLower(strings.TrimSpace(in.Code))
	if !aiCodeRe.MatchString(code) {
		return nil, apperr.Validation("MCP 服务标识须为 2–64 位小写字母开头，仅含小写字母、数字、中划线或下划线")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("MCP 服务名称不能为空")
	}
	endpoint, err := validateMCPEndpoint(in.EndpointURL)
	if err != nil {
		return nil, err
	}
	existing, err := s.aiRepo.GetMCPServerByCode(ctx, tid, code)
	if err != nil {
		return nil, err
	}
	if existing != nil {
		return nil, apperr.Conflict("该 MCP 服务标识已存在")
	}
	authType, header, secret, err := normalizeMCPAuth(&in)
	if err != nil {
		return nil, err
	}
	item := &domain.AIMCPServer{
		ID: uuid.NewString(), TenantID: tid, Code: code, Name: name,
		EndpointURL: endpoint, AuthType: authType, AuthHeader: header,
		Enabled: enabledOrDefault(in.Enabled, true),
	}
	if err := s.aiRepo.CreateMCPServer(ctx, item, secret); err != nil {
		return nil, err
	}
	// Audit detail intentionally excludes credentials.
	s.audit(ctx, p, "agent:mcp:server:create", "agent.mcp", item.ID, map[string]any{
		"code": item.Code, "name": item.Name, "endpoint_url": item.EndpointURL, "auth_type": authType, "enabled": item.Enabled,
	})
	return s.aiRepo.GetMCPServer(ctx, tid, item.ID)
}

func (s *AIConfigService) UpdateMCPServer(ctx context.Context, p principal.Principal, id string, in SaveMCPServerInput) (*domain.AIMCPServer, error) {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetMCPServer(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, apperr.NotFound("MCP 服务不存在")
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		return nil, apperr.Validation("MCP 服务名称不能为空")
	}
	endpoint, err := validateMCPEndpoint(in.EndpointURL)
	if err != nil {
		return nil, err
	}
	authType, header, secret, err := normalizeMCPAuth(&in)
	if err != nil {
		return nil, err
	}
	var secretUpdate *string
	if authType == domain.MCPAuthNone {
		empty := ""
		secretUpdate = &empty
	} else if secret != "" {
		secretUpdate = &secret
	} else if authType != item.AuthType {
		// Auth mode changed without a new secret: do not reuse credentials from another scheme.
		empty := ""
		secretUpdate = &empty
	}

	item.Name = name
	item.EndpointURL = endpoint
	item.AuthType = authType
	item.AuthHeader = header
	item.Enabled = enabledOrDefault(in.Enabled, item.Enabled)
	if err := s.aiRepo.UpdateMCPServer(ctx, item, secretUpdate); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:mcp:server:update", "agent.mcp", item.ID, map[string]any{
		"code": item.Code, "name": item.Name, "endpoint_url": item.EndpointURL, "auth_type": authType, "enabled": item.Enabled,
	})
	return s.aiRepo.GetMCPServer(ctx, tid, id)
}

func (s *AIConfigService) DeleteMCPServer(ctx context.Context, p principal.Principal, id string) error {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetMCPServer(ctx, tid, id)
	if err != nil {
		return err
	}
	if item == nil {
		return apperr.NotFound("MCP 服务不存在")
	}
	if err := s.aiRepo.DeleteMCPServer(ctx, tid, id); err != nil {
		return err
	}
	s.audit(ctx, p, "agent:mcp:server:delete", "agent.mcp", id, map[string]any{"code": item.Code, "name": item.Name})
	return nil
}

// ---------- MCP Tools & Built-in Catalog ----------

func (s *AIConfigService) ListMCPToolsCatalog(ctx context.Context, p principal.Principal) (*domain.MCPToolsCatalog, error) {
	tid := p.EffectiveTenant()
	tools, err := s.aiRepo.ListMCPTools(ctx, tid)
	if err != nil {
		return nil, err
	}
	if tools == nil {
		tools = []domain.AIMCPTool{}
	}
	servers, err := s.aiRepo.ListMCPServers(ctx, tid)
	if err != nil {
		return nil, err
	}
	serverMap := make(map[string]domain.AIMCPServer, len(servers))
	for _, sv := range servers {
		serverMap[sv.ID] = sv
	}
	for i := range tools {
		if sv, ok := serverMap[tools[i].ServerID]; ok {
			tools[i].ServerCode = sv.Code
			tools[i].ServerName = sv.Name
		}
	}

	builtins := make([]domain.BuiltinToolItem, 0)
	if s.svc != nil {
		views, err := s.svc.ListToolPolicies(ctx, p)
		if err == nil {
			for _, v := range views {
				builtins = append(builtins, domain.BuiltinToolItem{
					Name: v.Name, Title: v.Title, Description: v.Description,
					Category: v.Category, RiskLevel: string(v.RiskLevel), RequireConfirm: v.RequireConfirm,
				})
			}
		} else {
			for _, def := range s.svc.registry.List() {
				builtins = append(builtins, domain.BuiltinToolItem{
					Name: def.Name, Title: def.Title, Description: def.Description,
					Category: def.Category, RiskLevel: string(def.RiskLevel), RequireConfirm: def.RiskLevel == domain.RiskConfirm,
				})
			}
		}
	}
	return &domain.MCPToolsCatalog{MCPTools: tools, BuiltinTools: builtins}, nil
}

func validRiskLevel(v string) bool {
	return v == domain.MCPRiskRead || v == domain.MCPRiskConfirm
}

func (s *AIConfigService) CreateMCPTool(ctx context.Context, p principal.Principal, in CreateMCPToolInput) (*domain.AIMCPTool, error) {
	tid := p.EffectiveTenant()
	serverID := strings.TrimSpace(in.ServerID)
	if serverID == "" {
		return nil, apperr.Validation("请选择所属 MCP 服务")
	}
	server, err := s.aiRepo.GetMCPServer(ctx, tid, serverID)
	if err != nil {
		return nil, err
	}
	if server == nil {
		return nil, apperr.NotFound("所属 MCP 服务不存在")
	}
	toolName := strings.TrimSpace(in.ToolName)
	if toolName == "" || len([]rune(toolName)) > 128 || strings.ContainsAny(toolName, " \t\r\n") {
		return nil, apperr.Validation("工具名称不能为空且不能包含空白字符")
	}
	risk := strings.ToLower(strings.TrimSpace(in.RiskLevel))
	if risk == "" {
		risk = domain.MCPRiskRead
	}
	if !validRiskLevel(risk) {
		return nil, apperr.Validation("风险等级仅支持 read 或 confirm")
	}
	item := &domain.AIMCPTool{
		ID: uuid.NewString(), TenantID: tid, ServerID: serverID,
		QualifiedName: server.Code + "_" + toolName, ToolName: toolName,
		Description: strings.TrimSpace(in.Description), InputSchemaJSON: in.InputSchemaJSON,
		RiskLevel: risk, Enabled: enabledOrDefault(in.Enabled, true), UpdatedAt: time.Now().UTC(),
	}
	if err := s.aiRepo.CreateMCPTool(ctx, item); err != nil {
		return nil, apperr.Conflict("该工具限定名已存在或保存失败")
	}
	s.audit(ctx, p, "agent:mcp:tool:create", "agent.mcp", item.ID, map[string]any{
		"server_code": server.Code, "qualified_name": item.QualifiedName, "risk_level": risk, "enabled": item.Enabled,
	})
	return s.aiRepo.GetMCPTool(ctx, tid, item.ID)
}

func (s *AIConfigService) UpdateMCPTool(ctx context.Context, p principal.Principal, id string, in UpdateMCPToolInput) (*domain.AIMCPTool, error) {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetMCPTool(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if item == nil {
		return nil, apperr.NotFound("MCP 工具不存在")
	}
	if in.Description != nil {
		item.Description = strings.TrimSpace(*in.Description)
	}
	if in.InputSchemaJSON != nil {
		item.InputSchemaJSON = in.InputSchemaJSON
	}
	if in.RiskLevel != nil {
		risk := strings.ToLower(strings.TrimSpace(*in.RiskLevel))
		if !validRiskLevel(risk) {
			return nil, apperr.Validation("风险等级仅支持 read 或 confirm")
		}
		item.RiskLevel = risk
	}
	if in.Enabled != nil {
		item.Enabled = *in.Enabled
	}
	if err := s.aiRepo.UpdateMCPTool(ctx, item); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:mcp:tool:update", "agent.mcp", item.ID, map[string]any{
		"qualified_name": item.QualifiedName, "risk_level": item.RiskLevel, "enabled": item.Enabled,
	})
	return s.aiRepo.GetMCPTool(ctx, tid, id)
}

func (s *AIConfigService) DeleteMCPTool(ctx context.Context, p principal.Principal, id string) error {
	tid := p.EffectiveTenant()
	item, err := s.aiRepo.GetMCPTool(ctx, tid, id)
	if err != nil {
		return err
	}
	if item == nil {
		return apperr.NotFound("MCP 工具不存在")
	}
	if err := s.aiRepo.DeleteMCPTool(ctx, tid, id); err != nil {
		return err
	}
	s.audit(ctx, p, "agent:mcp:tool:delete", "agent.mcp", id, map[string]any{"qualified_name": item.QualifiedName})
	return nil
}

// ---------- MCP Streamable HTTP tools/list sync ----------

type rpcToolDef struct {
	Name        string         `json:"name"`
	Description string         `json:"description"`
	InputSchema map[string]any `json:"inputSchema"`
}

type rpcResponse struct {
	Result json.RawMessage `json:"result"`
	Error  *struct {
		Code    int    `json:"code"`
		Message string `json:"message"`
	} `json:"error"`
}

func (s *AIConfigService) mcpAuthHeaders(req *http.Request, server *domain.AIMCPServer, secret string) {
	if secret == "" {
		return
	}
	header := server.AuthHeader
	switch server.AuthType {
	case domain.MCPAuthBearer:
		if header == "" || strings.EqualFold(header, "Authorization") {
			req.Header.Set("Authorization", "Bearer "+secret)
		} else {
			req.Header.Set(header, secret)
		}
	case domain.MCPAuthAPIKey:
		if header == "" {
			header = "X-API-Key"
		}
		req.Header.Set(header, secret)
	}
}

func (s *AIConfigService) postMCP(ctx context.Context, server *domain.AIMCPServer, secret, sessionID string, payload any) (json.RawMessage, string, error) {
	body, err := json.Marshal(payload)
	if err != nil {
		return nil, "", err
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodPost, server.EndpointURL, bytes.NewReader(body))
	if err != nil {
		return nil, "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json, text/event-stream")
	if sessionID != "" {
		req.Header.Set("Mcp-Session-Id", sessionID)
	}
	s.mcpAuthHeaders(req, server, secret)

	resp, err := s.httpClient.Do(req)
	if err != nil {
		return nil, "", fmt.Errorf("连接 MCP 服务失败: %w", err)
	}
	defer resp.Body.Close()
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return nil, resp.Header.Get("Mcp-Session-Id"), fmt.Errorf("读取 MCP 响应失败: %w", err)
	}
	// Streamable HTTP may respond with SSE framing or plain JSON, or 202 for notifications.
	msgPayload := extractMCPMessage(raw, resp.Header.Get("Content-Type"))
	if resp.StatusCode < 200 || resp.StatusCode >= 300 {
		return nil, resp.Header.Get("Mcp-Session-Id"), fmt.Errorf("MCP 服务返回 HTTP %d: %s", resp.StatusCode, truncateRunes(string(msgPayload), 200))
	}
	return msgPayload, resp.Header.Get("Mcp-Session-Id"), nil
}

func extractMCPMessage(raw []byte, contentType string) []byte {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 {
		return nil
	}
	if strings.Contains(strings.ToLower(contentType), "text/event-stream") || trimmed[0] == 'e' || bytes.HasPrefix(trimmed, []byte("data:")) {
		var last []byte
		scanner := bufio.NewScanner(bytes.NewReader(raw))
		scanner.Buffer(make([]byte, 0, 64*1024), 8<<20)
		for scanner.Scan() {
			line := strings.TrimSpace(scanner.Text())
			if strings.HasPrefix(line, "data:") {
				data := strings.TrimSpace(strings.TrimPrefix(line, "data:"))
				if data != "" && data != "[DONE]" {
					last = []byte(data)
				}
			}
		}
		if len(last) > 0 {
			return last
		}
	}
	return trimmed
}

func parseToolsResult(msg []byte) ([]rpcToolDef, error) {
	if len(msg) == 0 {
		return nil, fmt.Errorf("MCP 服务返回空响应")
	}
	var rpc rpcResponse
	if err := json.Unmarshal(msg, &rpc); err != nil {
		return nil, fmt.Errorf("解析 MCP JSON-RPC 响应失败")
	}
	if rpc.Error != nil {
		return nil, fmt.Errorf("MCP 返回错误 (%d): %s", rpc.Error.Code, truncateRunes(rpc.Error.Message, 200))
	}
	var result struct {
		Tools []rpcToolDef `json:"tools"`
	}
	if len(rpc.Result) == 0 {
		return nil, fmt.Errorf("MCP 响应缺少 result 字段")
	}
	if err := json.Unmarshal(rpc.Result, &result); err != nil {
		return nil, fmt.Errorf("解析 MCP 工具列表失败")
	}
	return result.Tools, nil
}

func (s *AIConfigService) listRemoteTools(ctx context.Context, server *domain.AIMCPServer, secret string) ([]rpcToolDef, error) {
	callList := func(sessionID string) ([]rpcToolDef, error) {
		msg, _, err := s.postMCP(ctx, server, secret, sessionID, map[string]any{
			"jsonrpc": "2.0", "id": "tools-list-1", "method": "tools/list", "params": map[string]any{},
		})
		if err != nil {
			return nil, err
		}
		return parseToolsResult(msg)
	}

	tools, firstErr := callList("")
	if firstErr == nil {
		return tools, nil
	}

	// Fallback to full MCP initialize handshake for servers requiring session initialization.
	initMsg, sessionID, initErr := s.postMCP(ctx, server, secret, "", map[string]any{
		"jsonrpc": "2.0", "id": "initialize-1", "method": "initialize",
		"params": map[string]any{
			"protocolVersion": "2025-03-26",
			"capabilities":    map[string]any{},
			"clientInfo":      map[string]any{"name": "foundry-admin", "version": "1.0"},
		},
	})
	if initErr != nil {
		return nil, firstErr
	}
	var initRPC rpcResponse
	if err := json.Unmarshal(initMsg, &initRPC); err != nil || initRPC.Error != nil {
		return nil, firstErr
	}
	if _, _, err := s.postMCP(ctx, server, secret, sessionID, map[string]any{
		"jsonrpc": "2.0", "method": "notifications/initialized", "params": map[string]any{},
	}); err != nil {
		return nil, fmt.Errorf("MCP initialized 通知失败: %w", err)
	}
	tools, retryErr := callList(sessionID)
	if retryErr != nil {
		return nil, retryErr
	}
	return tools, nil
}

func (s *AIConfigService) SyncMCPServer(ctx context.Context, p principal.Principal, id string) (*MCPSyncResult, error) {
	tid := p.EffectiveTenant()
	server, err := s.aiRepo.GetMCPServer(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	if server == nil {
		return nil, apperr.NotFound("MCP 服务不存在")
	}
	secret, err := s.aiRepo.GetMCPServerSecret(ctx, tid, id)
	if err != nil {
		return nil, apperr.Internal("读取 MCP 服务凭据失败", err)
	}
	if server.AuthType != domain.MCPAuthNone && secret == "" {
		msg := "未配置上游鉴权凭据，请编辑服务填写 Token 或 API Key"
		_ = s.aiRepo.UpdateMCPServerSyncStatus(ctx, tid, id, "error", msg, time.Now().UTC())
		return nil, apperr.BadRequest(msg)
	}

	tools, syncErr := s.listRemoteTools(ctx, server, secret)
	now := time.Now().UTC()
	if syncErr != nil {
		msg := truncateRunes(syncErr.Error(), 500)
		if err := s.aiRepo.UpdateMCPServerSyncStatus(ctx, tid, id, "error", msg, now); err != nil {
			return nil, err
		}
		s.audit(ctx, p, "agent:mcp:server:sync", "agent.mcp", id, map[string]any{
			"code": server.Code, "status": "error", "error": msg,
		})
		return nil, apperr.BadRequest("MCP 工具同步失败: " + msg)
	}

	mapped := make([]domain.AIMCPTool, 0, len(tools))
	seen := make(map[string]bool, len(tools))
	for _, t := range tools {
		name := strings.TrimSpace(t.Name)
		if name == "" || seen[name] {
			continue
		}
		seen[name] = true
		mapped = append(mapped, domain.AIMCPTool{
			ID: uuid.NewString(), TenantID: tid, ServerID: server.ID, ToolName: name, Description: strings.TrimSpace(t.Description), InputSchemaJSON: t.InputSchema,
		})
	}
	if err := s.aiRepo.UpsertSyncedMCPTools(ctx, tid, server.ID, server.Code, mapped); err != nil {
		_ = s.aiRepo.UpdateMCPServerSyncStatus(ctx, tid, id, "error", "写入工具目录失败", now)
		return nil, apperr.Internal("写入 MCP 工具目录失败", err)
	}
	if err := s.aiRepo.UpdateMCPServerSyncStatus(ctx, tid, id, "ok", "", now); err != nil {
		return nil, err
	}
	s.audit(ctx, p, "agent:mcp:server:sync", "agent.mcp", id, map[string]any{
		"code": server.Code, "status": "ok", "synced": len(mapped),
	})
	updated, err := s.aiRepo.GetMCPServer(ctx, tid, id)
	if err != nil {
		return nil, err
	}
	return &MCPSyncResult{Synced: len(mapped), Server: updated}, nil
}
