package infrastructure

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sort"
	"strings"
	"time"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
)

type rawModelsEnvelope struct {
	Data []rawModelItem `json:"data"`
}

type rawModelItem struct {
	ID              string         `json:"id"`
	OwnedBy         string         `json:"owned_by"`
	Name            string         `json:"name"`
	ContextLength   int            `json:"context_length"`
	ContextWindow   int            `json:"context_window"`
	MaxInputTokens  int            `json:"max_input_tokens"`
	MaxTokens       int            `json:"max_tokens"`
	MaxOutputTokens int            `json:"max_output_tokens"`
	Architecture    *rawModelArch  `json:"architecture"`
	Capabilities    map[string]any `json:"capabilities"`
	TopProvider     *rawTopProv    `json:"top_provider"`
	Modalities      []string       `json:"modalities"`
	InputModalities []string       `json:"input_modalities"`
}

type rawModelArch struct {
	Modality        string   `json:"modality"`
	InputModalities []string `json:"input_modalities"`
}

type rawTopProv struct {
	ContextLength       int `json:"context_length"`
	MaxCompletionTokens int `json:"max_completion_tokens"`
}

func (f *EinoModelFactory) DiscoverModels(
	ctx context.Context,
	protocol, baseURL, apiKey, apiVersion string,
	byAzure bool,
) (*domain.DiscoverModelsResult, error) {
	isAzure := byAzure || strings.EqualFold(strings.TrimSpace(protocol), "azure_openai")
	candidates := domain.BaseURLCandidates(baseURL, isAzure)
	if len(candidates) == 0 {
		return nil, fmt.Errorf("接口地址（Base URL）不能为空")
	}

	client := &http.Client{Timeout: 15 * time.Second}
	var lastErr error

	for _, cand := range candidates {
		endpoint := cand + "/models"
		if isAzure {
			ver := strings.TrimSpace(apiVersion)
			if ver == "" {
				ver = "2024-10-21"
			}
			endpoint = cand + "/openai/models?api-version=" + ver
		}

		req, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
		if err != nil {
			lastErr = err
			continue
		}
		if strings.TrimSpace(apiKey) != "" {
			if isAzure {
				req.Header.Set("api-key", strings.TrimSpace(apiKey))
			} else {
				req.Header.Set("Authorization", "Bearer "+strings.TrimSpace(apiKey))
			}
		}
		req.Header.Set("Accept", "application/json")

		resp, err := client.Do(req)
		if err != nil {
			lastErr = fmt.Errorf("请求 %s 失败: %w", endpoint, err)
			continue
		}
		body, readErr := io.ReadAll(io.LimitReader(resp.Body, 4<<20))
		_ = resp.Body.Close()
		if readErr != nil {
			lastErr = fmt.Errorf("读取响应失败: %w", readErr)
			continue
		}
		if resp.StatusCode == http.StatusNotFound && len(candidates) > 1 {
			lastErr = fmt.Errorf("%s 返回 404", endpoint)
			continue
		}
		if resp.StatusCode < 200 || resp.StatusCode >= 300 {
			snippet := strings.TrimSpace(string(body))
			if len(snippet) > 220 {
				snippet = snippet[:220] + "…"
			}
			return nil, fmt.Errorf("拉取模型列表失败（HTTP %d）: %s", resp.StatusCode, snippet)
		}

		var env rawModelsEnvelope
		if err := json.Unmarshal(body, &env); err != nil {
			return nil, fmt.Errorf("解析模型列表响应失败: %w", err)
		}

		models := make([]domain.DiscoveredModel, 0, len(env.Data))
		seen := make(map[string]bool, len(env.Data))
		for _, item := range env.Data {
			id := strings.TrimSpace(item.ID)
			if id == "" || seen[id] {
				continue
			}
			seen[id] = true
			models = append(models, inferDiscoveredModel(item))
		}

		sort.SliceStable(models, func(i, j int) bool {
			if models[i].Recommended != models[j].Recommended {
				return models[i].Recommended
			}
			catRank := func(c string) int {
				switch c {
				case "vision":
					return 1
				case "reasoning":
					return 2
				case "chat":
					return 3
				case "image":
					return 4
				case "audio":
					return 5
				case "embedding":
					return 6
				default:
					return 7
				}
			}
			if catRank(models[i].Category) != catRank(models[j].Category) {
				return catRank(models[i].Category) < catRank(models[j].Category)
			}
			return models[i].ID < models[j].ID
		})

		return &domain.DiscoverModelsResult{
			ResolvedBaseURL: cand,
			Models:          models,
		}, nil
	}

	if lastErr == nil {
		lastErr = fmt.Errorf("未探测到可用的模型列表接口")
	}
	return nil, lastErr
}

// inferDiscoveredModel resolves model specs using the same 3-layer truth source as Magpie/cc-switch:
//  1. Provider /models explicit metadata (highest priority)
//  2. Embedded models.dev standard catalog (with NewAPI prefix/suffix normalization)
//  3. Honest "unknown" classification (never silently inventing a fake 128K context window)
func inferDiscoveredModel(item rawModelItem) domain.DiscoveredModel {
	id := strings.TrimSpace(item.ID)
	lower := strings.ToLower(id)
	display := strings.TrimSpace(item.Name)
	if display == "" {
		display = id
	}

	probeSource := "unknown"
	matchedID := ""
	ctxWindow := 0
	maxIn := item.MaxInputTokens
	maxOut := 0
	hasMeta := false

	// ---------- Layer 1: Provider /models explicit metadata ----------
	for _, c := range []int{item.ContextWindow, item.ContextLength} {
		if c > 0 {
			ctxWindow = c
			hasMeta = true
			probeSource = "metadata"
			break
		}
	}
	if ctxWindow == 0 && item.TopProvider != nil && item.TopProvider.ContextLength > 0 {
		ctxWindow = item.TopProvider.ContextLength
		hasMeta = true
		probeSource = "metadata"
	}
	if maxIn > 0 {
		hasMeta = true
		probeSource = "metadata"
	}
	for _, m := range []int{item.MaxOutputTokens, item.MaxTokens} {
		if m > 0 {
			maxOut = m
			hasMeta = true
			probeSource = "metadata"
			break
		}
	}
	if maxOut == 0 && item.TopProvider != nil && item.TopProvider.MaxCompletionTokens > 0 {
		maxOut = item.TopProvider.MaxCompletionTokens
		hasMeta = true
		probeSource = "metadata"
	}

	supportsVision := false
	supportsTools := true
	supportsReasoning := false
	hasVisionMeta := false
	hasToolsMeta := false
	hasReasoningMeta := false

	checkModList := func(mods []string) {
		for _, m := range mods {
			ml := strings.ToLower(m)
			if strings.Contains(ml, "image") || strings.Contains(ml, "vision") {
				supportsVision = true
				hasVisionMeta = true
				probeSource = "metadata"
			}
		}
	}
	checkModList(item.InputModalities)
	checkModList(item.Modalities)
	if item.Architecture != nil {
		checkModList(item.Architecture.InputModalities)
		if strings.Contains(strings.ToLower(item.Architecture.Modality), "image->") ||
			strings.Contains(strings.ToLower(item.Architecture.Modality), "+image") {
			supportsVision = true
			hasVisionMeta = true
			probeSource = "metadata"
		}
	}
	if item.Capabilities != nil {
		if v, ok := item.Capabilities["vision"].(bool); ok {
			supportsVision = v
			hasVisionMeta = true
			probeSource = "metadata"
		}
		if v, ok := item.Capabilities["function_calling"].(bool); ok {
			supportsTools = v
			hasToolsMeta = true
			probeSource = "metadata"
		}
		if v, ok := item.Capabilities["tools"].(bool); ok {
			supportsTools = v
			hasToolsMeta = true
			probeSource = "metadata"
		}
		if v, ok := item.Capabilities["reasoning"].(bool); ok {
			supportsReasoning = v
			hasReasoningMeta = true
			probeSource = "metadata"
		}
	}

	// ---------- Layer 2: Embedded models.dev standard catalog ----------
	if cat, ok := defaultCatalog.Lookup(id); ok {
		matchedID = cat.MatchedID
		if ctxWindow == 0 && cat.Context > 0 {
			ctxWindow = cat.Context
		}
		if maxIn == 0 && cat.Input > 0 {
			maxIn = cat.Input
		}
		if maxOut == 0 && cat.Output > 0 {
			maxOut = cat.Output
		}
		if !hasVisionMeta {
			supportsVision = cat.SupportsVision
		}
		if !hasToolsMeta {
			supportsTools = cat.SupportsTools
		}
		if !hasReasoningMeta {
			supportsReasoning = cat.SupportsReasoning
		}
		if !hasMeta {
			probeSource = "models_dev"
		}
	}

	// ---------- Layer 3: Classify category (non-chat detection) ----------
	category := "chat"
	switch {
	case containsAny(lower, "embedding", "embed", "bge-", "e5-", "rerank", "text-embedding"):
		category = "embedding"
		supportsTools = false
		supportsVision = false
	case containsAny(lower, "whisper", "tts", "asr", "audio", "speech", "cosyvoice", "paraformer"):
		category = "audio"
		supportsTools = false
		supportsVision = false
	case containsAny(lower, "dall-e", "flux", "sdxl", "stable-diffusion", "kolors", "wanx", "imagen", "cogview"):
		category = "image"
		supportsTools = false
		supportsVision = false
	default:
		if supportsReasoning {
			category = "reasoning"
		} else if supportsVision {
			category = "vision"
		}
	}

	if maxIn == 0 && ctxWindow > 0 {
		maxIn = ctxWindow
	}

	out := domain.DiscoveredModel{
		ID:                id,
		DisplayName:       display,
		OwnedBy:           item.OwnedBy,
		Category:          category,
		ContextWindow:     ctxWindow,
		SupportsVision:    supportsVision,
		SupportsTools:     supportsTools,
		SupportsReasoning: supportsReasoning,
		Recommended:       category == "chat" || category == "vision" || category == "reasoning",
		MatchedModelID:    matchedID,
		ProbeSource:       probeSource,
	}

	if maxIn > 0 {
		v := maxIn
		out.MaxInputTokens = &v
	}
	if supportsVision {
		out.ImageDetail = "auto"
	}
	if maxOut > 0 {
		m := maxOut
		if supportsReasoning {
			out.MaxCompletionTokens = &m
		} else {
			out.MaxTokens = &m
		}
	}
	if supportsReasoning {
		out.ReasoningEffort = "medium"
	} else if out.Recommended {
		temp := float32(0.2)
		out.Temperature = &temp
	}
	return out
}

func containsAny(s string, subs ...string) bool {
	for _, sub := range subs {
		if strings.Contains(s, sub) {
			return true
		}
	}
	return false
}
