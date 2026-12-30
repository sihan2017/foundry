package infrastructure

import (
	"strings"

	"github.com/zhoujian/go-react-admin/server/internal/shared/secretbox"
)

// SecretBox provides authenticated AES-256-GCM encryption for persisted LLM API keys.
type SecretBox struct {
	*secretbox.Box
}

func NewSecretBox(secret string) *SecretBox {
	if strings.TrimSpace(secret) == "" {
		secret = "foundry-local-default-agent-secret"
	}
	return &SecretBox{Box: secretbox.New("foundry-agent-model-key", secret)}
}

// MaskAPIKey returns a safe preview string that never leaks the full credential.
func MaskAPIKey(raw string) string {
	s := strings.TrimSpace(raw)
	if s == "" {
		return ""
	}
	r := []rune(s)
	if len(r) <= 8 {
		return "••••••••"
	}
	return string(r[:4]) + "••••" + string(r[len(r)-4:])
}
