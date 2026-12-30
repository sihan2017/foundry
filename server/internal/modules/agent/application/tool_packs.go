package application

import (
	"encoding/json"
	"fmt"
	"sort"
	"strings"

	"github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
	"github.com/zhoujian/go-react-admin/server/internal/shared/principal"
)

const (
	loadToolPackName      = "load_tool_pack"
	unloadToolPackName    = "unload_tool_pack"
	progressiveThreshold  = 6 // Enable progressive pack loading once visible tools exceed 6
	maxLoadedPacksPerTurn = 2 // Cap simultaneously mounted domain packs to bound context size
)

type ToolPackMeta = domain.ToolPackMeta

var canonicalToolPacks = []ToolPackMeta{
	{ID: "org", Title: "组织与人员", Description: "集团组织概览、组织架构树增删改查、标准岗位管理、员工查询/建档/调动/启停"},
	{ID: "authz", Title: "权限中心", Description: "系统角色列表、员工角色授权查询、实时权限测算、授予与撤销角色"},
	{ID: "iam", Title: "身份与接入", Description: "企业 SSO 连接器、OAuth 接入应用、API 访问密钥查询/签发/吊销"},
	{ID: "orgsync", Title: "组织同步", Description: "外部组织主数据同步源配置、同步历史记录、触发后台同步"},
	{ID: "meta", Title: "动态模型引擎", Description: "已发布动态业务模型查看、业务台账记录查询与增删改"},
	{ID: "system", Title: "系统运维", Description: "系统审计日志检索、后台异步任务队列查询、失败任务重试与取消"},
}

func resolveToolPacks(allowedTools []domain.ToolDef, extraPacks []ToolPackMeta) []ToolPackMeta {
	out := make([]ToolPackMeta, 0, len(canonicalToolPacks)+len(extraPacks))
	index := make(map[string]int, len(canonicalToolPacks)+len(extraPacks))
	for _, p := range canonicalToolPacks {
		index[p.ID] = len(out)
		out = append(out, p)
	}
	extras := append([]ToolPackMeta(nil), extraPacks...)
	sort.Slice(extras, func(i, j int) bool { return extras[i].ID < extras[j].ID })
	for _, p := range extras {
		if p.ID == "" {
			continue
		}
		if pos, ok := index[p.ID]; ok {
			out[pos] = p
		} else {
			index[p.ID] = len(out)
			out = append(out, p)
		}
	}
	var inferred []string
	seenInferred := make(map[string]bool)
	for _, t := range allowedTools {
		cat := strings.TrimSpace(t.Category)
		if cat == "" {
			continue
		}
		if _, known := index[cat]; !known && !seenInferred[cat] {
			seenInferred[cat] = true
			inferred = append(inferred, cat)
		}
	}
	sort.Strings(inferred)
	for _, cat := range inferred {
		out = append(out, ToolPackMeta{ID: cat, Title: cat, Description: cat + " 扩展工具包"})
	}
	return out
}

func toolPackTitle(id string) string {
	return toolPackTitleWithPacks(id, nil)
}

func toolPackTitleWithPacks(id string, extraPacks []ToolPackMeta) string {
	for _, p := range resolveToolPacks(nil, extraPacks) {
		if p.ID == id {
			return p.Title
		}
	}
	return id
}

func buildLoadToolPackMetaTool(packs []ToolPackMeta) domain.ToolDef {
	ids := make([]string, 0, len(packs))
	for _, p := range packs {
		ids = append(ids, p.ID)
	}
	return domain.ToolDef{
		Name:        loadToolPackName,
		Title:       "按需加载领域工具包",
		Description: fmt.Sprintf("按业务领域渐进式加载所需工具包（最多同时挂载 %d 个，超出自动卸载最久未用包）。可选领域：%s。", maxLoadedPacksPerTurn, strings.Join(ids, " / ")),
		Category:    "system",
		RiskLevel:   domain.RiskRead,
		Parameters: map[string]domain.ParamSpec{
			"packs": {
				Type:        "string",
				Description: `要加载的领域标识，单个或多个用逗号分隔，例如 "org" 或 "org,authz"`,
				Required:    true,
			},
		},
	}
}

func buildUnloadToolPackMetaTool() domain.ToolDef {
	return domain.ToolDef{
		Name:        unloadToolPackName,
		Title:       "卸载不再使用的工具包",
		Description: "完成某领域操作后卸载对应工具包以释放上下文窗口。可传领域标识（逗号分隔）或 all。",
		Category:    "system",
		RiskLevel:   domain.RiskRead,
		Parameters: map[string]domain.ParamSpec{
			"packs": {
				Type:        "string",
				Description: `要卸载的领域标识（逗号分隔）或 "all"`,
				Required:    true,
			},
		},
	}
}

// buildStaticSystemPrompt produces a 100% STATIC system prompt with ZERO
// per-user, per-route, or per-turn dynamic tokens so upstream LLM providers
// achieve maximum KV / Prompt Prefix Cache hit rates across requests.
func buildStaticSystemPrompt(allowedTools []domain.ToolDef, progressive bool) string {
	return buildStaticSystemPromptWithPacks(allowedTools, progressive, nil)
}

func buildStaticSystemPromptWithPacks(allowedTools []domain.ToolDef, progressive bool, extraPacks []ToolPackMeta) string {
	var b strings.Builder
	b.WriteString("你是 Foundry 企业应用基座的内置智能助手「铸灵」。\n")
	b.WriteString("核心工作准则：\n")
	b.WriteString("1. 严禁编造组织、人员、权限或台账数据，必须通过真实受控工具查询。\n")
	b.WriteString("2. 所有工具均受当前操作者的实时权限与行级数据范围约束，无权限时如实说明。\n")
	b.WriteString("3. 缺失必填参数时严禁猜测、捏造或静默填默认值：调用任何带必填参数的工具（尤其是新增、修改、授权、调动、删除等写操作）前，若用户尚未提供全部必填信息，必须先用中文清晰向用户询问所有缺失项（涉及组织、角色、模型等实体时，可先调用只读查询工具列出候选项供用户选择），等用户确认补充后再发起写操作。\n")
	b.WriteString("4. 写操作类工具默认生成待确认卡片，由用户人工批准后执行（除非管理员已在策略中显式授权免确认）。\n")
	b.WriteString("5. 每次查询结束后必须输出清晰、完整的中文 Markdown 总结：凡涉及统计分布、组织列表、人员清单、台账明细或对比数据，优先使用 Markdown 表格呈现，并辅以核心结论；严禁暴露内部英文工具名，严禁留空回复。\n")
	if progressive {
		b.WriteString("6. 工具渐进式加载机制：为保持上下文精简与高频前缀缓存，平台工具按业务领域分块。\n")
		b.WriteString("   - 需要调用业务能力前，先调用 `load_tool_pack` 按需挂载对应领域工具包；\n")
		b.WriteString("   - 切换领域或不再需要时，可调用 `unload_tool_pack` 卸载旧包；\n")
		b.WriteString("   - 简单寒暄或纯知识问答直接回复，无需加载工具包。\n")
		b.WriteString("可用领域工具包目录：\n")

		counts := make(map[string]int)
		for _, t := range allowedTools {
			cat := t.Category
			if cat == "" {
				cat = "system"
			}
			counts[cat]++
		}
		for _, pack := range resolveToolPacks(allowedTools, extraPacks) {
			if cnt := counts[pack.ID]; cnt > 0 {
				fmt.Fprintf(&b, "- `%s`（%s，%d 个工具）：%s\n", pack.ID, pack.Title, cnt, pack.Description)
			}
		}
	}
	return strings.TrimSpace(b.String())
}

// appendDynamicRuntimeContext appends ALL volatile per-turn context at the
// VERY END of the current user message so everything before it (static system
// prompt + tool definitions + immutable conversation history) remains cache-hot.
func appendDynamicRuntimeContext(userContent string, p principal.Principal, execMode string, ctxMap map[string]any, loadedPacks []string) string {
	route := "/"
	if v, ok := ctxMap["route"].(string); ok && strings.TrimSpace(v) != "" {
		route = strings.TrimSpace(v)
	}
	modeDesc := "计划执行（复杂任务先调用 update_execution_plan 制定 2~5 步中文计划再有序执行）"
	if execMode == "direct" {
		modeDesc = "快速直答（直接用最少步骤给出精准结论）"
	}
	packsDesc := "未挂载（需先按需 load_tool_pack）"
	if len(loadedPacks) > 0 {
		packsDesc = strings.Join(loadedPacks, ", ")
	}
	return fmt.Sprintf(
		"%s\n\n<runtime_context>\n操作用户：%s（@%s） | 租户：%s | 当前页面：%s\n执行模式：%s\n当前已挂载工具包：%s\n</runtime_context>",
		userContent,
		p.DisplayName,
		p.Username,
		p.EffectiveTenant(),
		route,
		modeDesc,
		packsDesc,
	)
}

// assembleActiveTools builds the deterministic, prefix-cache-friendly tool list
// for the current LLM step: core meta-tools first, then tools from loaded packs
// sorted canonically by (pack order, tool name).
func assembleActiveTools(allowedTools []domain.ToolDef, execMode string, progressive bool, loadedPacks []string) []domain.ToolDef {
	return assembleActiveToolsWithPacks(allowedTools, execMode, progressive, loadedPacks, nil)
}

func assembleActiveToolsWithPacks(allowedTools []domain.ToolDef, execMode string, progressive bool, loadedPacks []string, extraPacks []ToolPackMeta) []domain.ToolDef {
	if !progressive {
		out := make([]domain.ToolDef, 0, len(allowedTools)+1)
		if execMode == "plan" {
			out = append(out, buildPlanMetaTool())
		}
		out = append(out, allowedTools...)
		return out
	}

	packs := resolveToolPacks(allowedTools, extraPacks)
	out := make([]domain.ToolDef, 0, 16)
	out = append(out, buildLoadToolPackMetaTool(packs), buildUnloadToolPackMetaTool())
	if execMode == "plan" {
		out = append(out, buildPlanMetaTool())
	}

	loadedSet := make(map[string]bool, len(loadedPacks))
	for _, id := range loadedPacks {
		loadedSet[id] = true
	}

	packRank := make(map[string]int, len(packs))
	for idx, p := range packs {
		packRank[p.ID] = idx
	}

	var mounted []domain.ToolDef
	for _, t := range allowedTools {
		cat := t.Category
		if cat == "" {
			cat = "system"
		}
		if loadedSet[cat] {
			mounted = append(mounted, t)
		}
	}
	sort.Slice(mounted, func(i, j int) bool {
		ci, cj := mounted[i].Category, mounted[j].Category
		if ci != cj {
			return packRank[ci] < packRank[cj]
		}
		return mounted[i].Name < mounted[j].Name
	})

	return append(out, mounted...)
}

func parsePackIDs(args map[string]any) []string {
	if args == nil {
		return nil
	}
	raw, ok := args["packs"]
	if !ok || raw == nil {
		return nil
	}
	var out []string
	switch v := raw.(type) {
	case string:
		trimmed := strings.TrimSpace(v)
		if strings.HasPrefix(trimmed, "[") {
			var arr []string
			if json.Unmarshal([]byte(trimmed), &arr) == nil {
				for _, item := range arr {
					if id := strings.ToLower(strings.TrimSpace(item)); id != "" {
						out = append(out, id)
					}
				}
				return out
			}
		}
		for _, part := range strings.FieldsFunc(trimmed, func(r rune) bool {
			return r == ',' || r == '，' || r == ' ' || r == ';'
		}) {
			if id := strings.ToLower(strings.TrimSpace(part)); id != "" {
				out = append(out, id)
			}
		}
	case []any:
		for _, item := range v {
			if id := strings.ToLower(strings.TrimSpace(fmt.Sprint(item))); id != "" {
				out = append(out, id)
			}
		}
	}
	return out
}

// applyLoadPacks mounts requested valid packs with LRU eviction capped at maxLoadedPacksPerTurn.
func applyLoadPacks(current []string, requested []string, allowedTools []domain.ToolDef) (next []string, loaded []string, evicted []string, invalid []string) {
	available := make(map[string]int)
	for _, t := range allowedTools {
		cat := t.Category
		if cat == "" {
			cat = "system"
		}
		available[cat]++
	}

	next = append([]string(nil), current...)
	for _, req := range requested {
		if available[req] == 0 {
			invalid = append(invalid, req)
			continue
		}
		// Move to MRU position if already loaded, otherwise append.
		idx := -1
		for i, cur := range next {
			if cur == req {
				idx = i
				break
			}
		}
		if idx >= 0 {
			next = append(next[:idx], next[idx+1:]...)
		}
		next = append(next, req)
		loaded = append(loaded, req)
	}

	for len(next) > maxLoadedPacksPerTurn {
		evicted = append(evicted, next[0])
		next = next[1:]
	}
	return next, loaded, evicted, invalid
}

func applyUnloadPacks(current []string, requested []string) (next []string, removed []string) {
	if len(requested) == 0 {
		return current, nil
	}
	for _, r := range requested {
		if r == "all" || r == "*" {
			return nil, append([]string(nil), current...)
		}
	}
	drop := make(map[string]bool, len(requested))
	for _, r := range requested {
		drop[r] = true
	}
	for _, cur := range current {
		if drop[cur] {
			removed = append(removed, cur)
		} else {
			next = append(next, cur)
		}
	}
	return next, removed
}
