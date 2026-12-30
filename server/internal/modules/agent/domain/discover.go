package domain

import (
	"context"
	"strings"
)

// DiscoveredModel describes one model returned from a provider's /models endpoint,
// enriched with inferred capability defaults so users can pick and apply directly.
type DiscoveredModel struct {
	ID                  string   `json:"id"`
	DisplayName         string   `json:"display_name"`
	OwnedBy             string   `json:"owned_by,omitempty"`
	Category            string   `json:"category"` // chat | vision | reasoning | embedding | audio | image
	ContextWindow       int      `json:"context_window"`
	MaxInputTokens      *int     `json:"max_input_tokens,omitempty"`
	MaxTokens           *int     `json:"max_tokens,omitempty"`
	MaxCompletionTokens *int     `json:"max_completion_tokens,omitempty"`
	Temperature         *float32 `json:"temperature,omitempty"`
	ReasoningEffort     string   `json:"reasoning_effort,omitempty"`
	SupportsVision      bool     `json:"supports_vision"`
	SupportsTools       bool     `json:"supports_tools"`
	SupportsReasoning   bool     `json:"supports_reasoning"`
	ImageDetail         string   `json:"image_detail,omitempty"`
	Recommended         bool     `json:"recommended"`
	MatchedModelID      string   `json:"matched_model_id,omitempty"`
	ProbeSource         string   `json:"probe_source"` // metadata | models_dev | unknown
}

// DiscoverModelsRequest specifies connection info for probing available models.
type DiscoverModelsRequest struct {
	ProviderID string `json:"provider_id,omitempty"`
	Protocol   string `json:"protocol,omitempty"`
	BaseURL    string `json:"base_url,omitempty"`
	APIKey     string `json:"api_key,omitempty"`
	ByAzure    bool   `json:"by_azure,omitempty"`
	APIVersion string `json:"api_version,omitempty"`
}

// DiscoverModelsResult returns the normalized base URL that responded and all discovered models.
type DiscoverModelsResult struct {
	ResolvedBaseURL string            `json:"resolved_base_url"`
	Models          []DiscoveredModel `json:"models"`
}

// ModelDiscoverer probes a provider endpoint for available models and capabilities.
type ModelDiscoverer interface {
	DiscoverModels(ctx context.Context, protocol, baseURL, apiKey, apiVersion string, byAzure bool) (*DiscoverModelsResult, error)
}

// NormalizeBaseURL trims whitespace, trailing slashes, and accidental endpoint suffixes
// (/chat/completions, /models), and appends /v1 for OpenAI-compatible hosts when no
// version segment is present.
func NormalizeBaseURL(raw string, byAzure bool) string {
	s := strings.TrimSpace(raw)
	s = strings.TrimRight(s, "/")
	if s == "" {
		if byAzure {
			return ""
		}
		return "https://api.openai.com/v1"
	}
	if byAzure {
		return s
	}

	lower := strings.ToLower(s)
	for _, suffix := range []string{"/chat/completions", "/completions", "/embeddings", "/models"} {
		if strings.HasSuffix(lower, suffix) {
			s = strings.TrimRight(s[:len(s)-len(suffix)], "/")
			lower = strings.ToLower(s)
		}
	}

	if hasVersionSegment(lower) {
		return s
	}
	return s + "/v1"
}

func hasVersionSegment(lowerURL string) bool {
	// Match common OpenAI-compatible API version paths like /v1, /v2, /v3, /v4, /v1beta, /compatible-mode/v1
	idx := strings.Index(lowerURL, "://")
	path := lowerURL
	if idx >= 0 {
		rest := lowerURL[idx+3:]
		slash := strings.Index(rest, "/")
		if slash < 0 {
			return false
		}
		path = rest[slash:]
	}
	for _, seg := range strings.Split(path, "/") {
		if seg == "" {
			continue
		}
		if len(seg) >= 2 && seg[0] == 'v' && seg[1] >= '0' && seg[1] <= '9' {
			return true
		}
	}
	return false
}

// BaseURLCandidates returns ordered base URL candidates for probing /models:
// first the normalized URL (with /v1 if missing), then the raw trimmed URL if distinct.
func BaseURLCandidates(raw string, byAzure bool) []string {
	s := strings.TrimRight(strings.TrimSpace(raw), "/")
	if s == "" {
		if byAzure {
			return nil
		}
		return []string{"https://api.openai.com/v1"}
	}
	if byAzure {
		return []string{s}
	}
	lower := strings.ToLower(s)
	for _, suffix := range []string{"/chat/completions", "/completions", "/embeddings", "/models"} {
		if strings.HasSuffix(lower, suffix) {
			s = strings.TrimRight(s[:len(s)-len(suffix)], "/")
			lower = strings.ToLower(s)
		}
	}

	norm := NormalizeBaseURL(s, false)
	if strings.EqualFold(norm, s) {
		return []string{norm}
	}
	return []string{norm, s}
}
