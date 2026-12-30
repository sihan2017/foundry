package domain

import (
	"context"
	"encoding/json"
	"fmt"
	"reflect"
	"sort"
	"strings"

	"github.com/zhoujian/go-react-admin/server/internal/shared/apperr"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

// TypedToolMeta declares the static metadata of a strongly-typed AI tool.
// Its Parameter schema is deterministically derived from the Go struct type In.
type TypedToolMeta struct {
	Name         string
	Title        string
	Description  string
	Category     string // org | authz | iam | orgsync | meta | system
	RiskLevel    RiskLevel
	RequiredPerm string
	ResourceType string
}

// RegisterTypedTool registers a strongly-typed tool whose parameter schema,
// required-field checks, and enum validation are derived directly from In's
// struct tags (`json`, `desc`, `required:"true"`, `enum:"a,b"`).
//
// This guarantees the schema advertised to the LLM and the validation executed
// at runtime share a single source of truth and cannot drift.
func RegisterTypedTool[In any](
	reg *ToolRegistry,
	meta TypedToolMeta,
	handler func(ctx context.Context, p principal.Principal, in In) (string, error),
) {
	var zero In
	params, err := DeriveParamSpecs(reflect.TypeOf(zero))
	if err != nil {
		panic(fmt.Sprintf("RegisterTypedTool(%s): %v", meta.Name, err))
	}

	reg.Register(ToolDef{
		Name:         meta.Name,
		Title:        meta.Title,
		Description:  meta.Description,
		Category:     meta.Category,
		RiskLevel:    meta.RiskLevel,
		RequiredPerm: meta.RequiredPerm,
		ResourceType: meta.ResourceType,
		Parameters:   params,
		Execute: func(ctx context.Context, p principal.Principal, rawArgs map[string]any) (string, error) {
			if err := ValidateArgsAgainstSpecs(rawArgs, params); err != nil {
				return "", err
			}
			var in In
			if len(rawArgs) > 0 {
				b, err := json.Marshal(rawArgs)
				if err != nil {
					return "", apperr.Validation("参数序列化失败：" + err.Error())
				}
				if err := json.Unmarshal(b, &in); err != nil {
					return "", apperr.Validation("参数格式不正确：" + err.Error())
				}
			}
			return handler(ctx, p, in)
		},
	})
}

// DeriveParamSpecs reflects a Go struct type into deterministic ParamSpec definitions.
func DeriveParamSpecs(t reflect.Type) (map[string]ParamSpec, error) {
	if t == nil {
		return map[string]ParamSpec{}, nil
	}
	if t.Kind() == reflect.Pointer {
		t = t.Elem()
	}
	if t.Kind() != reflect.Struct {
		return nil, fmt.Errorf("tool input type must be a struct, got %s", t.Kind())
	}

	specs := make(map[string]ParamSpec, t.NumField())
	for i := 0; i < t.NumField(); i++ {
		f := t.Field(i)
		if !f.IsExported() {
			continue
		}
		jsonTag := f.Tag.Get("json")
		if jsonTag == "-" {
			continue
		}
		name := strings.Split(jsonTag, ",")[0]
		if name == "" {
			name = strings.ToLower(f.Name)
		}

		paramType := goTypeToParamType(f.Type)
		required := f.Tag.Get("required") == "true" || strings.Contains(f.Tag.Get("binding"), "required")
		desc := strings.TrimSpace(f.Tag.Get("desc"))

		var enums []string
		if rawEnum := strings.TrimSpace(f.Tag.Get("enum")); rawEnum != "" {
			for _, part := range strings.Split(rawEnum, ",") {
				if v := strings.TrimSpace(part); v != "" {
					enums = append(enums, v)
				}
			}
		}

		specs[name] = ParamSpec{
			Type:        paramType,
			Description: desc,
			Required:    required,
			Enum:        enums,
		}
	}
	return specs, nil
}

// ValidateArgsAgainstSpecs enforces required fields and enum constraints
// deterministically using the exact same ParamSpec map sent to the LLM.
// All missing required fields (with their human descriptions) are reported in
// one deterministic pass so the assistant can ask the user once instead of
// guessing or ping-ponging.
func ValidateArgsAgainstSpecs(args map[string]any, specs map[string]ParamSpec) error {
	names := make([]string, 0, len(specs))
	for name := range specs {
		names = append(names, name)
	}
	sort.Strings(names)

	var missing []string
	var invalid []string
	for _, name := range names {
		spec := specs[name]
		val, exists := args[name]
		empty := !exists || val == nil
		if !empty {
			if s, ok := val.(string); ok && strings.TrimSpace(s) == "" {
				empty = true
			}
			if m, ok := val.(map[string]any); ok && len(m) == 0 {
				empty = true
			}
		}
		if spec.Required && empty {
			if spec.Description != "" {
				missing = append(missing, fmt.Sprintf("%s（%s）", name, spec.Description))
			} else {
				missing = append(missing, name)
			}
			continue
		}
		if !empty && len(spec.Enum) > 0 {
			strVal := strings.TrimSpace(fmt.Sprint(val))
			matched := false
			for _, allowed := range spec.Enum {
				if strVal == allowed {
					matched = true
					break
				}
			}
			if !matched {
				invalid = append(invalid, fmt.Sprintf("参数 %s 的值 %q 无效，可选值：%s", name, strVal, strings.Join(spec.Enum, " / ")))
			}
		}
	}
	if len(missing) > 0 || len(invalid) > 0 {
		var parts []string
		if len(missing) > 0 {
			parts = append(parts, "缺少必填参数："+strings.Join(missing, "、"))
		}
		if len(invalid) > 0 {
			parts = append(parts, strings.Join(invalid, "；"))
		}
		return apperr.Validation(strings.Join(parts, "；"))
	}
	return nil
}

func goTypeToParamType(t reflect.Type) string {
	for t.Kind() == reflect.Pointer {
		t = t.Elem()
	}
	switch t.Kind() {
	case reflect.String:
		return "string"
	case reflect.Bool:
		return "boolean"
	case reflect.Int, reflect.Int8, reflect.Int16, reflect.Int32, reflect.Int64,
		reflect.Uint, reflect.Uint8, reflect.Uint16, reflect.Uint32, reflect.Uint64:
		return "integer"
	case reflect.Float32, reflect.Float64:
		return "number"
	case reflect.Map, reflect.Struct:
		return "object"
	case reflect.Slice, reflect.Array:
		return "array"
	default:
		return "string"
	}
}
