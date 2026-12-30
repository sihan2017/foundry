package bootstrap

import (
	"context"
	"strings"
	"testing"

	agentdomain "github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

func TestAllPlatformAgentToolsSatisfySingleSourceContract(t *testing.T) {
	reg := agentdomain.NewToolRegistry()
	RegisterAllPlatformAgentTools(reg, nil)
	tools := reg.List()

	if len(tools) < 30 {
		t.Fatalf("expected at least 30 registered platform tools, got %d", len(tools))
	}

	validCategories := map[string]bool{
		"org": true, "authz": true, "iam": true, "orgsync": true, "meta": true, "system": true,
	}

	p := principal.Principal{ID: "test", TenantID: "default", Username: "admin"}

	for _, tool := range tools {
		if strings.TrimSpace(tool.Title) == "" {
			t.Errorf("tool %s missing Chinese Title", tool.Name)
		}
		if strings.TrimSpace(tool.Description) == "" {
			t.Errorf("tool %s missing Description", tool.Name)
		}
		if !validCategories[tool.Category] {
			t.Errorf("tool %s has invalid category %q", tool.Name, tool.Category)
		}
		if tool.RiskLevel != agentdomain.RiskRead && tool.RiskLevel != agentdomain.RiskConfirm {
			t.Errorf("tool %s has invalid risk level %q", tool.Name, tool.RiskLevel)
		}

		// Verify required-field contract enforcement without needing a live DB.
		hasRequired := false
		for _, spec := range tool.Parameters {
			if spec.Required {
				hasRequired = true
				break
			}
		}
		if hasRequired {
			_, err := tool.Execute(context.Background(), p, map[string]any{})
			if err == nil || !strings.Contains(err.Error(), "缺少必填参数") {
				t.Errorf("tool %s declared required params but empty args returned err=%v", tool.Name, err)
			}
		}

		// Verify enum constraint enforcement.
		for paramName, spec := range tool.Parameters {
			if len(spec.Enum) == 0 {
				continue
			}
			args := map[string]any{}
			for k, ps := range tool.Parameters {
				if ps.Required {
					args[k] = "dummy"
				}
			}
			args[paramName] = "__invalid_enum_value__"
			_, err := tool.Execute(context.Background(), p, args)
			if err == nil || !strings.Contains(err.Error(), "无效") {
				t.Errorf("tool %s param %s enum validation did not reject invalid value, err=%v", tool.Name, paramName, err)
			}
		}
	}
}
