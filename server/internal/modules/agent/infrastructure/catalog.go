package infrastructure

import (
	"bytes"
	"compress/gzip"
	"context"
	_ "embed"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"regexp"
	"strings"
	"sync"
	"time"
)

//go:embed bundled/api.json.gz
var bundledModelsDevGz []byte

const modelsDevURL = "https://models.dev/api.json"

type CatalogEntry struct {
	MatchedID         string
	DisplayName       string
	Context           int
	Input             int
	Output            int
	SupportsVision    bool
	SupportsVideo     bool
	SupportsAudio     bool
	SupportsTools     bool
	SupportsReasoning bool
}

type rawModelsDevProvider struct {
	Models map[string]rawModelsDevModel `json:"models"`
}

type rawModelsDevModel struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Reasoning  bool   `json:"reasoning"`
	ToolCall   bool   `json:"tool_call"`
	Modalities struct {
		Input  []string `json:"input"`
		Output []string `json:"output"`
	} `json:"modalities"`
	Limit struct {
		Context int `json:"context"`
		Input   int `json:"input"`
		Output  int `json:"output"`
	} `json:"limit"`
}

type ModelCatalog struct {
	mu      sync.RWMutex
	loaded  bool
	entries map[string]CatalogEntry
	count   int
	source  string
	synced  time.Time
}

var defaultCatalog = &ModelCatalog{}

func (c *ModelCatalog) ensureLoaded() {
	c.mu.RLock()
	if c.loaded {
		c.mu.RUnlock()
		return
	}
	c.mu.RUnlock()

	c.mu.Lock()
	defer c.mu.Unlock()
	if c.loaded {
		return
	}
	if err := c.loadFromGzipLocked(bundledModelsDevGz, "bundled", time.Time{}); err != nil {
		c.entries = map[string]CatalogEntry{}
		c.loaded = true
	}
}

func (c *ModelCatalog) loadFromGzipLocked(gz []byte, source string, syncedAt time.Time) error {
	r, err := gzip.NewReader(bytes.NewReader(gz))
	if err != nil {
		return err
	}
	defer r.Close()
	raw, err := io.ReadAll(r)
	if err != nil {
		return err
	}
	return c.loadFromJSONLocked(raw, source, syncedAt)
}

func (c *ModelCatalog) loadFromJSONLocked(raw []byte, source string, syncedAt time.Time) error {
	var providers map[string]rawModelsDevProvider
	if err := json.Unmarshal(raw, &providers); err != nil {
		return err
	}
	entries := make(map[string]CatalogEntry, 1024)
	for _, prov := range providers {
		for mid, m := range prov.Models {
			key := strings.ToLower(strings.TrimSpace(mid))
			if key == "" {
				continue
			}
			ctxLim := m.Limit.Context
			outLim := m.Limit.Output
			inLim := m.Limit.Input
			if inLim <= 0 {
				inLim = ctxLim
			}
			if ctxLim <= 0 && outLim <= 0 {
				continue
			}

			var vision, video, audio bool
			for _, mod := range m.Modalities.Input {
				switch strings.ToLower(mod) {
				case "image":
					vision = true
				case "video":
					video = true
				case "audio":
					audio = true
				}
			}

			cand := CatalogEntry{
				MatchedID:         mid,
				DisplayName:       m.Name,
				Context:           ctxLim,
				Input:             inLim,
				Output:            outLim,
				SupportsVision:    vision,
				SupportsVideo:     video,
				SupportsAudio:     audio,
				SupportsTools:     m.ToolCall,
				SupportsReasoning: m.Reasoning,
			}

			// Prefer entries with richer limits and non-free canonical records
			prev, exists := entries[key]
			if !exists || catalogEntryScore(key, cand) > catalogEntryScore(key, prev) {
				entries[key] = cand
			}
		}
	}
	c.entries = entries
	c.count = len(entries)
	c.source = source
	c.synced = syncedAt
	c.loaded = true
	return nil
}

func catalogEntryScore(key string, e CatalogEntry) int {
	score := 0
	if e.Context > 0 {
		score += e.Context / 1000
	}
	if e.Output > 0 {
		score += 50
	}
	if e.SupportsVision {
		score += 20
	}
	if e.SupportsTools {
		score += 10
	}
	if strings.Contains(key, "-free") {
		score -= 500
	}
	return score
}

// Refresh fetches the latest https://models.dev/api.json into memory.
func (c *ModelCatalog) Refresh(ctx context.Context) (int, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, modelsDevURL, nil)
	if err != nil {
		return 0, err
	}
	client := &http.Client{Timeout: 20 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return 0, fmt.Errorf("同步 models.dev 失败: %w", err)
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return 0, fmt.Errorf("同步 models.dev 返回 HTTP %d", resp.StatusCode)
	}
	raw, err := io.ReadAll(io.LimitReader(resp.Body, 24<<20))
	if err != nil {
		return 0, err
	}
	c.mu.Lock()
	defer c.mu.Unlock()
	if err := c.loadFromJSONLocked(raw, "remote", time.Now().UTC()); err != nil {
		return 0, err
	}
	return c.count, nil
}

// Lookup resolves a raw gateway model ID (including NewAPI channel prefixes/suffixes)
// against the models.dev catalog.
func (c *ModelCatalog) Lookup(rawID string) (CatalogEntry, bool) {
	c.ensureLoaded()
	c.mu.RLock()
	defer c.mu.RUnlock()

	for _, cand := range normalizeModelCandidates(rawID) {
		if e, ok := c.entries[cand]; ok {
			return e, true
		}
	}
	return CatalogEntry{}, false
}

var (
	prefixStripRe = regexp.MustCompile(`^(gpu|npu|vllm|ollama|local|azure|bedrock|openai|anthropic|vertex|umans|dashscope|bailian|newapi|oneapi)[-_]`)
	suffixStripRe = regexp.MustCompile(`[-_](std|plus|pro|lite|mini|free|latest|preview|beta|alpha|exp|v\d+|[0-9]{2}|[0-9]{4}|[0-9]{8})$`)
)

// normalizeModelCandidates generates ordered lookup keys for gateway-wrapped model IDs.
// Example: "DeepSeek-V4.1-Flash-1214-10-std" ->
//   "deepseek-v4.1-flash-1214-10-std", "deepseek-v4.1-flash-1214-10", "deepseek-v4.1-flash-1214", "deepseek-v4.1-flash"
func normalizeModelCandidates(rawID string) []string {
	s := strings.ToLower(strings.TrimSpace(rawID))
	if s == "" {
		return nil
	}

	seen := map[string]bool{}
	var out []string
	add := func(v string) {
		v = strings.Trim(v, "-_/")
		if v != "" && !seen[v] {
			seen[v] = true
			out = append(out, v)
		}
	}

	add(s)
	// Strip namespace prefix like "zai-org/GLM-5.3"
	if idx := strings.LastIndex(s, "/"); idx >= 0 && idx+1 < len(s) {
		s = s[idx+1:]
		add(s)
	}
	// Strip provider/cluster prefix like "gpu-"
	base := s
	for i := 0; i < 2; i++ {
		next := prefixStripRe.ReplaceAllString(base, "")
		if next == base {
			break
		}
		base = next
		add(base)
	}

	// Iteratively strip trailing channel/tier/date suffixes (-std, -plus, -10, -1214, etc.)
	cur := base
	for i := 0; i < 5; i++ {
		next := suffixStripRe.ReplaceAllString(cur, "")
		if next == cur || len(next) < 3 {
			break
		}
		cur = next
		add(cur)
	}

	// Common alias for shorthand "deepseek-flash" -> "deepseek-v4.1-flash"
	if strings.Contains(cur, "deepseek-flash") {
		add("deepseek-v4.1-flash")
		add("deepseek-v4-flash")
	}
	// Qwen dash/dot normalization: "qwen3-8-27b" -> "qwen3.8-27b"
	dotted := regexp.MustCompile(`(qwen|glm|deepseek|claude|gemini)(\d)-(\d)`).ReplaceAllString(cur, `$1$2.$3`)
	if dotted != cur {
		add(dotted)
	}

	return out
}
