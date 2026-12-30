package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strings"

	"github.com/zhoujian/go-react-admin/server/internal/bootstrap"
	agentdomain "github.com/zhoujian/go-react-admin/server/internal/modules/agent/domain"
)

type manifestParam struct {
	Type        string   `json:"type"`
	Description string   `json:"description"`
	Required    bool     `json:"required"`
	Enum        []string `json:"enum,omitempty"`
}

type manifestTool struct {
	Name         string                   `json:"name"`
	Title        string                   `json:"title"`
	Description  string                   `json:"description"`
	Category     string                   `json:"category"`
	RiskLevel    string                   `json:"risk_level"`
	RequiredPerm string                   `json:"required_perm,omitempty"`
	ResourceType string                   `json:"resource_type,omitempty"`
	Parameters   map[string]manifestParam `json:"parameters"`
}

type manifestDoc struct {
	TotalTools int            `json:"total_tools"`
	Packs      map[string]int `json:"packs"`
	Tools      []manifestTool `json:"tools"`
}

func main() {
	jsonOut := flag.String("json", "../server/internal/modules/agent/tool_catalog.json", "output path for deterministic JSON tool catalog")
	mdOut := flag.String("md", "../docs/AGENT_TOOLS.md", "output path for deterministic Markdown tool reference")
	flag.Parse()

	reg := agentdomain.NewToolRegistry()
	bootstrap.RegisterAllPlatformAgentTools(reg, nil)
	tools := reg.List()

	packCounts := make(map[string]int)
	doc := manifestDoc{
		TotalTools: len(tools),
		Packs:      packCounts,
		Tools:      make([]manifestTool, 0, len(tools)),
	}

	for _, t := range tools {
		cat := t.Category
		if cat == "" {
			cat = "system"
		}
		packCounts[cat]++
		params := make(map[string]manifestParam, len(t.Parameters))
		for k, v := range t.Parameters {
			params[k] = manifestParam{
				Type:        v.Type,
				Description: v.Description,
				Required:    v.Required,
				Enum:        v.Enum,
			}
		}
		doc.Tools = append(doc.Tools, manifestTool{
			Name:         t.Name,
			Title:        t.Title,
			Description:  t.Description,
			Category:     cat,
			RiskLevel:    string(t.RiskLevel),
			RequiredPerm: t.RequiredPerm,
			ResourceType: t.ResourceType,
			Parameters:   params,
		})
	}

	sort.Slice(doc.Tools, func(i, j int) bool {
		if doc.Tools[i].Category != doc.Tools[j].Category {
			return doc.Tools[i].Category < doc.Tools[j].Category
		}
		return doc.Tools[i].Name < doc.Tools[j].Name
	})

	if *jsonOut != "" {
		raw, err := json.MarshalIndent(doc, "", "  ")
		if err != nil {
			fatal(err)
		}
		raw = append(raw, '\n')
		if err := writeFile(*jsonOut, raw); err != nil {
			fatal(err)
		}
	}

	if *mdOut != "" {
		md := renderMarkdown(doc)
		if err := writeFile(*mdOut, []byte(md)); err != nil {
			fatal(err)
		}
	}

	fmt.Printf("Generated deterministic AI tool catalog: %d tools across %d packs.\n", doc.TotalTools, len(doc.Packs))
}

func renderMarkdown(doc manifestDoc) string {
	var b strings.Builder
	b.WriteString("# Foundry AI 受控工具清单（确定性生成）\n\n")
	b.WriteString("> 本文件由 `make gen-agent-tools`（`server/cmd/toolgen`）从强类型工具契约自动生成，严禁手工漂移维护。\n\n")
	fmt.Fprintf(&b, "- 工具总数：**%d**\n", doc.TotalTools)
	fmt.Fprintf(&b, "- 工具分块数：**%d**（运行时采用按需渐进加载 + LRU 卸载，单轮最多挂载 2 个领域包）\n\n", len(doc.Packs))

	byPack := make(map[string][]manifestTool)
	for _, t := range doc.Tools {
		byPack[t.Category] = append(byPack[t.Category], t)
	}
	packOrder := []string{"org", "authz", "iam", "orgsync", "meta", "system"}
	for _, pack := range packOrder {
		list := byPack[pack]
		if len(list) == 0 {
			continue
		}
		fmt.Fprintf(&b, "## 领域包：`%s`（%d 个工具）\n\n", pack, len(list))
		b.WriteString("| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |\n")
		b.WriteString("| --- | --- | --- | --- | --- | --- | --- |\n")
		for _, t := range list {
			risk := "查询放行"
			if t.RiskLevel == "confirm" {
				risk = "操作（默认确认）"
			}
			var reqs, opts []string
			for k, p := range t.Parameters {
				label := "`" + k + "`"
				if len(p.Enum) > 0 {
					label += " (" + strings.Join(p.Enum, "/") + ")"
				}
				if p.Required {
					reqs = append(reqs, label)
				} else {
					opts = append(opts, label)
				}
			}
			sort.Strings(reqs)
			sort.Strings(opts)
			reqStr := "—"
			if len(reqs) > 0 {
				reqStr = strings.Join(reqs, ", ")
			}
			optStr := "—"
			if len(opts) > 0 {
				optStr = strings.Join(opts, ", ")
			}
			perm := t.RequiredPerm
			if perm == "" {
				perm = "按模型/记录动态鉴权"
			}
			fmt.Fprintf(&b, "| `%s` | %s | %s | `%s` | %s | %s | %s |\n",
				t.Name, t.Title, risk, perm, reqStr, optStr, t.Description)
		}
		b.WriteString("\n")
	}
	return b.String()
}

func writeFile(path string, data []byte) error {
	if err := os.MkdirAll(filepath.Dir(path), 0o755); err != nil {
		return err
	}
	return os.WriteFile(path, data, 0o644)
}

func fatal(err error) {
	fmt.Fprintf(os.Stderr, "toolgen error: %v\n", err)
	os.Exit(1)
}
