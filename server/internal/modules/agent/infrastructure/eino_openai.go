package infrastructure

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strings"
	"time"

	einoModel "github.com/cloudwego/eino/components/model"
	"github.com/cloudwego/eino/schema"
	einoOpenAI "github.com/cloudwego/eino-ext/components/model/openai"
	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
)

// EinoModelFactory adapts CloudWeGo Eino's OpenAI ChatModel behind Foundry's
// domain.ModelInvoker port, mapping every supported Eino parameter and multimodal
// image input dynamically from persisted tenant ModelProfiles.
type EinoModelFactory struct{}

func NewEinoModelFactory() *EinoModelFactory {
	return &EinoModelFactory{}
}

func (f *EinoModelFactory) buildChatModel(ctx context.Context, profile domain.ModelProfile) (einoModel.ToolCallingChatModel, error) {
	timeout := time.Duration(profile.TimeoutSeconds) * time.Second
	if timeout <= 0 {
		timeout = 60 * time.Second
	}

	cmCfg := &einoOpenAI.ChatModelConfig{
		APIKey:              profile.APIKey,
		BaseURL:             strings.TrimRight(strings.TrimSpace(profile.BaseURL), "/"),
		Model:               strings.TrimSpace(profile.Model),
		ByAzure:             profile.ByAzure || profile.Provider == "azure_openai",
		APIVersion:          strings.TrimSpace(profile.APIVersion),
		Timeout:             timeout,
		MaxTokens:           profile.MaxTokens,
		MaxCompletionTokens: profile.MaxCompletionTokens,
		Temperature:         profile.Temperature,
		TopP:                profile.TopP,
		PresencePenalty:     profile.PresencePenalty,
		FrequencyPenalty:    profile.FrequencyPenalty,
		Seed:                profile.Seed,
		Stop:                profile.StopSequences,
		ExtraFields:         profile.ExtraFields,
	}

	switch strings.ToLower(strings.TrimSpace(profile.ReasoningEffort)) {
	case "low":
		cmCfg.ReasoningEffort = einoOpenAI.ReasoningEffortLevelLow
	case "medium":
		cmCfg.ReasoningEffort = einoOpenAI.ReasoningEffortLevelMedium
	case "high":
		cmCfg.ReasoningEffort = einoOpenAI.ReasoningEffortLevelHigh
	}

	cm, err := einoOpenAI.NewChatModel(ctx, cmCfg)
	if err != nil {
		return nil, fmt.Errorf("init eino openai chat model (%s): %w", profile.Model, err)
	}
	return cm, nil
}

func (f *EinoModelFactory) Generate(
	ctx context.Context,
	profile domain.ModelProfile,
	messages []domain.ChatMessage,
	tools []domain.ToolDef,
) (domain.ChatMessage, error) {
	cm, err := f.buildChatModel(ctx, profile)
	if err != nil {
		return domain.ChatMessage{}, err
	}

	activeModel := cm
	if profile.SupportsTools && len(tools) > 0 {
		toolInfos := make([]*schema.ToolInfo, 0, len(tools))
		for _, td := range tools {
			toolInfos = append(toolInfos, toEinoToolInfo(td))
		}
		activeModel, err = cm.WithTools(toolInfos)
		if err != nil {
			return domain.ChatMessage{}, fmt.Errorf("bind eino tools: %w", err)
		}
	}

	defaultDetail := toImageDetail(profile.ImageDetail)
	einoMsgs := make([]*schema.Message, 0, len(messages))
	for _, m := range messages {
		einoMsgs = append(einoMsgs, toEinoMessage(m, profile.SupportsVision, defaultDetail))
	}

	resp, err := activeModel.Generate(ctx, einoMsgs)
	if err != nil {
		return domain.ChatMessage{}, err
	}
	return fromEinoMessage(resp), nil
}

func (f *EinoModelFactory) GenerateStream(
	ctx context.Context,
	profile domain.ModelProfile,
	messages []domain.ChatMessage,
	tools []domain.ToolDef,
	onChunk func(domain.StreamChunk),
) (domain.ChatMessage, error) {
	cm, err := f.buildChatModel(ctx, profile)
	if err != nil {
		return domain.ChatMessage{}, err
	}

	activeModel := cm
	if profile.SupportsTools && len(tools) > 0 {
		toolInfos := make([]*schema.ToolInfo, 0, len(tools))
		for _, td := range tools {
			toolInfos = append(toolInfos, toEinoToolInfo(td))
		}
		activeModel, err = cm.WithTools(toolInfos)
		if err != nil {
			return domain.ChatMessage{}, fmt.Errorf("bind eino tools: %w", err)
		}
	}

	defaultDetail := toImageDetail(profile.ImageDetail)
	einoMsgs := make([]*schema.Message, 0, len(messages))
	for _, m := range messages {
		einoMsgs = append(einoMsgs, toEinoMessage(m, profile.SupportsVision, defaultDetail))
	}

	reader, err := activeModel.Stream(ctx, einoMsgs)
	if err != nil {
		return domain.ChatMessage{}, err
	}
	defer reader.Close()

	var chunks []*schema.Message
	for {
		chunk, recvErr := reader.Recv()
		if errors.Is(recvErr, io.EOF) {
			break
		}
		if recvErr != nil {
			return domain.ChatMessage{}, recvErr
		}
		if chunk == nil {
			continue
		}
		chunks = append(chunks, chunk)
		if onChunk != nil && (chunk.ReasoningContent != "" || chunk.Content != "") {
			onChunk(domain.StreamChunk{
				ReasoningDelta: chunk.ReasoningContent,
				ContentDelta:   chunk.Content,
			})
		}
	}

	if len(chunks) == 0 {
		return domain.ChatMessage{Role: domain.RoleAssistant}, nil
	}
	merged, err := schema.ConcatMessages(chunks)
	if err != nil {
		// Fallback manual merge if roles/names differ across chunks.
		var contentBuf strings.Builder
		var allTools []domain.ToolInvocation
		for _, c := range chunks {
			contentBuf.WriteString(c.Content)
			msg := fromEinoMessage(c)
			allTools = append(allTools, msg.ToolCalls...)
		}
		return domain.ChatMessage{
			Role:      domain.RoleAssistant,
			Content:   contentBuf.String(),
			ToolCalls: allTools,
		}, nil
	}
	return fromEinoMessage(merged), nil
}

func (f *EinoModelFactory) TestConnection(ctx context.Context, profile domain.ModelProfile) (string, int64, error) {
	testProfile := profile
	if testProfile.TimeoutSeconds <= 0 || testProfile.TimeoutSeconds > 20 {
		testProfile.TimeoutSeconds = 20
	}
	maxTok := 32
	if testProfile.MaxTokens == nil && testProfile.MaxCompletionTokens == nil {
		testProfile.MaxTokens = &maxTok
	}
	start := time.Now()
	resp, err := f.Generate(ctx, testProfile, []domain.ChatMessage{
		{Role: domain.RoleUser, Content: "Reply with OK."},
	}, nil)
	latency := time.Since(start).Milliseconds()
	if err != nil {
		return "", latency, err
	}
	return strings.TrimSpace(resp.Content), latency, nil
}

func toEinoToolInfo(td domain.ToolDef) *schema.ToolInfo {
	info := &schema.ToolInfo{
		Name: td.Name,
		Desc: td.Description,
	}
	if len(td.Parameters) > 0 {
		params := make(map[string]*schema.ParameterInfo, len(td.Parameters))
		for k, p := range td.Parameters {
			dt := schema.String
			switch strings.ToLower(p.Type) {
			case "number":
				dt = schema.Number
			case "integer":
				dt = schema.Integer
			case "boolean":
				dt = schema.Boolean
			case "object":
				dt = schema.Object
			case "array":
				dt = schema.Array
			}
			pi := &schema.ParameterInfo{
				Type:     dt,
				Desc:     p.Description,
				Required: p.Required,
				Enum:     p.Enum,
			}
			if dt == schema.Array {
				pi.ElemInfo = &schema.ParameterInfo{Type: schema.String}
			}
			params[k] = pi
		}
		info.ParamsOneOf = schema.NewParamsOneOfByParams(params)
	}
	return info
}

func toImageDetail(raw string) schema.ImageURLDetail {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "low":
		return schema.ImageURLDetailLow
	case "high":
		return schema.ImageURLDetailHigh
	default:
		return schema.ImageURLDetailAuto
	}
}

func toEinoMessage(m domain.ChatMessage, supportsVision bool, defaultDetail schema.ImageURLDetail) *schema.Message {
	switch m.Role {
	case domain.RoleSystem:
		return schema.SystemMessage(m.Content)
	case domain.RoleUser:
		if supportsVision && len(m.Images) > 0 {
			parts := make([]schema.MessageInputPart, 0, len(m.Images)+1)
			if strings.TrimSpace(m.Content) != "" {
				parts = append(parts, schema.MessageInputPart{
					Type: schema.ChatMessagePartTypeText,
					Text: m.Content,
				})
			}
			for _, img := range m.Images {
				detail := defaultDetail
				if img.Detail != "" {
					detail = toImageDetail(img.Detail)
				}
				if part, ok := buildImagePart(img, detail); ok {
					parts = append(parts, part)
				}
			}
			if len(parts) > 0 {
				return &schema.Message{
					Role:                  schema.User,
					UserInputMultiContent: parts,
				}
			}
		}
		return schema.UserMessage(m.Content)
	case domain.RoleTool:
		return schema.ToolMessage(m.Content, m.ToolCallID, schema.WithToolName(m.ToolName))
	default:
		var tcs []schema.ToolCall
		for _, tc := range m.ToolCalls {
			args := tc.RawArgs
			if args == "" {
				b, _ := json.Marshal(tc.Arguments)
				args = string(b)
			}
			tcs = append(tcs, schema.ToolCall{
				ID:   tc.ID,
				Type: "function",
				Function: schema.FunctionCall{
					Name:      tc.Name,
					Arguments: args,
				},
			})
		}
		return schema.AssistantMessage(m.Content, tcs)
	}
}

func buildImagePart(img domain.ImageAttachment, detail schema.ImageURLDetail) (schema.MessageInputPart, bool) {
	if raw := strings.TrimSpace(img.DataURL); strings.HasPrefix(raw, "data:") {
		// Split "data:image/png;base64,<b64>" per Eino's MessagePartCommon recommendation.
		meta, payload, ok := strings.Cut(strings.TrimPrefix(raw, "data:"), ",")
		if ok && payload != "" {
			mime := img.MIMEType
			if mime == "" {
				mime = strings.TrimSuffix(meta, ";base64")
			}
			if mime == "" {
				mime = "image/png"
			}
			b64 := payload
			return schema.MessageInputPart{
				Type: schema.ChatMessagePartTypeImageURL,
				Image: &schema.MessageInputImage{
					MessagePartCommon: schema.MessagePartCommon{
						Base64Data: &b64,
						MIMEType:   mime,
					},
					Detail: detail,
				},
			}, true
		}
	}
	if u := strings.TrimSpace(img.URL); u != "" {
		urlCopy := u
		return schema.MessageInputPart{
			Type: schema.ChatMessagePartTypeImageURL,
			Image: &schema.MessageInputImage{
				MessagePartCommon: schema.MessagePartCommon{
					URL:      &urlCopy,
					MIMEType: img.MIMEType,
				},
				Detail: detail,
			},
		}, true
	}
	return schema.MessageInputPart{}, false
}

func fromEinoMessage(m *schema.Message) domain.ChatMessage {
	if m == nil {
		return domain.ChatMessage{Role: domain.RoleAssistant}
	}
	out := domain.ChatMessage{
		Role:    domain.RoleAssistant,
		Content: m.Content,
	}
	for _, tc := range m.ToolCalls {
		args := map[string]any{}
		if strings.TrimSpace(tc.Function.Arguments) != "" {
			_ = json.Unmarshal([]byte(tc.Function.Arguments), &args)
		}
		out.ToolCalls = append(out.ToolCalls, domain.ToolInvocation{
			ID:        tc.ID,
			Name:      tc.Function.Name,
			Arguments: args,
			RawArgs:   tc.Function.Arguments,
		})
	}
	return out
}
