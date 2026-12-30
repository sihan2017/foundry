package infrastructure

import (
	"testing"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
)

func TestNormalizeBaseURLAndCandidates(t *testing.T) {
	cases := []struct {
		raw  string
		want string
	}{
		{"https://llm.talkweb.com.cn", "https://llm.talkweb.com.cn/v1"},
		{"https://llm.talkweb.com.cn/", "https://llm.talkweb.com.cn/v1"},
		{"https://llm.talkweb.com.cn/v1", "https://llm.talkweb.com.cn/v1"},
		{"https://llm.talkweb.com.cn/v1/", "https://llm.talkweb.com.cn/v1"},
		{"https://llm.talkweb.com.cn/v1/chat/completions", "https://llm.talkweb.com.cn/v1"},
		{"https://dashscope.aliyuncs.com/compatible-mode/v1/", "https://dashscope.aliyuncs.com/compatible-mode/v1"},
		{"https://open.bigmodel.cn/api/paas/v4", "https://open.bigmodel.cn/api/paas/v4"},
		{"", "https://api.openai.com/v1"},
	}
	for _, tc := range cases {
		if got := domain.NormalizeBaseURL(tc.raw, false); got != tc.want {
			t.Errorf("NormalizeBaseURL(%q) = %q, want %q", tc.raw, got, tc.want)
		}
	}
}

func TestInferDiscoveredModelWithModelsDevCatalog(t *testing.T) {
	// 1. NewAPI wrapped Talkweb model matches models.dev after stripping channel/date suffixes
	ds := inferDiscoveredModel(rawModelItem{ID: "DeepSeek-V4.1-Flash-1214-10-std"})
	if ds.ProbeSource != "models_dev" {
		t.Fatalf("expected models_dev source for DeepSeek-V4.1-Flash-1214-10-std, got %s", ds.ProbeSource)
	}
	if ds.ContextWindow < 200000 || !ds.SupportsVision || !ds.SupportsReasoning {
		t.Fatalf("expected real models.dev specs for deepseek-v4.1-flash, got %+v", ds)
	}

	// 2. GLM-5.3-10-plus matches models.dev
	glm := inferDiscoveredModel(rawModelItem{ID: "GLM-5.3-10-plus"})
	if glm.ProbeSource != "models_dev" || glm.ContextWindow < 200000 {
		t.Fatalf("expected real models.dev specs for GLM-5.3-10-plus, got %+v", glm)
	}

	// 3. Gateway-provided explicit metadata always wins over models.dev
	meta := inferDiscoveredModel(rawModelItem{
		ID:            "custom-corp-model",
		ContextLength: 262144,
		Capabilities:  map[string]any{"vision": true, "function_calling": true},
	})
	if meta.ProbeSource != "metadata" || meta.ContextWindow != 262144 || !meta.SupportsVision || !meta.SupportsTools {
		t.Fatalf("expected metadata-driven inference, got %+v", meta)
	}

	// 4. Unknown custom model honestly reports "unknown" instead of guessing 128K
	unk := inferDiscoveredModel(rawModelItem{ID: "my-totally-private-model-xyz"})
	if unk.ProbeSource != "unknown" || unk.ContextWindow != 0 {
		t.Fatalf("expected unknown source and 0 context window, got %+v", unk)
	}
}
