# `*.uml.json` 声明式规格 Schema 参考

> 渲染引擎：[`scripts/svgkit_uml.py`](../../../../scripts/svgkit_uml.py) · CLI：[`scripts/generate-uml-svgs.py`](../../../../scripts/generate-uml-svgs.py)
> 完整可运行样例见 [`../examples/`](../examples/)（9 种图各 1 份真实 Foundry 样例）。

---

## 1. 顶层通用字段

```json
{
  "type": "sequence | state | activity | class | er | usecase | component | deployment | package",
  "code": "UML-SEQ-01",
  "title": "主标题",
  "subtitle": "一句话说明核心意图与代码来源",
  "view": "可选，覆盖顶栏『视角: ...』标签",
  "refs": ["APP-07", "ENT-11", "INT-12"]
}
```
- `code` 必须以 `UML-` 开头，且全仓唯一（推荐按图类前缀：`UML-SEQ-`、`UML-STM-`、`UML-ACT-`、`UML-CLS-`、`UML-ERD-`、`UML-UC-`、`UML-CMP-`、`UML-DEP-`、`UML-PKG-`）。
- `refs` 可选，渲染在顶栏下方作为「挂接」胶囊，关联 4A ID。
- 所有 `tone` 字段仅允许：`sky` | `cyan` | `indigo` | `amber` | `emerald` | `violet` | `rose` | `slate`。

---

## 2. 时序图（`type: "sequence"`）

```json
{
  "type": "sequence",
  "code": "UML-SEQ-01",
  "title": "...",
  "autonumber": true,
  "participants": [
    { "id": "u", "label": "管理员", "sub": "web-admin", "kind": "actor | participant | boundary | control | entity | database", "tone": "sky" }
  ],
  "steps": [
    { "msg": ["u", "api"], "text": "POST /path", "kind": "sync | async | return | create", "activate": true, "deactivate": false },
    { "activate": "api" },
    { "deactivate": "api" },
    { "note": "说明文字", "over": ["api", "db"] },
    { "divider": "阶段分隔线" },
    {
      "frag": "alt | opt | loop | par | ref | break",
      "cond": "条件表达式",
      "steps": [ ... ],
      "else": [
        { "cond": "else 条件", "steps": [ ... ] }
      ]
    }
  ]
}
```
- `msg: ["a", "a"]` 自动渲染右侧直角自调用回环。
- `frag` 支持任意层嵌套（例如外层 CAS `alt` 内嵌执行结果 `alt`）。

---

## 3. 网格图通用结构（其余 8 种图）

适用于 `state` / `activity` / `class` / `er` / `usecase` / `component` / `deployment` / `package`：

```json
{
  "type": "state",
  "grid": { "cols": 4, "rows": 3, "row_heights": [130, 170, 130], "x0": 40 },
  "lanes": [
    { "id": "l1", "label": "泳道名称", "tone": "sky" }
  ],
  "containers": [
    { "cells": [col0, row0, col1, row1], "style": "zone | system | composite | package | node3d", "tone": "indigo", "label": "标题", "sub": "副标", "stereotype": "device", "dashed": false, "pad": 10 }
  ],
  "nodes": [
    { "id": "n1", "kind": "...", "at": [col, row], "w": 220, "h": 62, "dx": 0, "dy": 0, "tone": "amber", "label": "...", "sub": "...", "dashed": false }
  ],
  "edges": [
    {
      "from": "n1", "to": "n2",
      "kind": "transition | flow | sync | async | return | association | directed | generalization | realization | dependency | composition | aggregation | include | extend | assembly | anchor | relation",
      "from_side": "top | bottom | left | right",
      "to_side": "top | bottom | left | right",
      "from_off": 0, "to_off": 0,
      "route": "auto | h | v | hv | vh | hvh | vhv",
      "mid": 290,
      "via": [[x1, y1], [x2, y2]],
      "label": "边文字（可用 \\n 换行）",
      "label_at": [x, y], "label_dx": 0, "label_dy": 0,
      "from_label": "1", "to_label": "0..*",
      "from_card": "one | zero_one | many | one_many | zero_many",
      "to_card": "one | zero_one | many | one_many | zero_many"
    }
  ]
}
```

### 节点 `kind` 专属字段
| `kind` | 适用图 | 专属字段 |
| --- | --- | --- |
| `initial` / `final` | `state` / `activity` | `label`（可选小标注） |
| `state` | `state` | `body: ["entry / ...", "do / ..."]`（有 `body` 时渲染带分割线的复合状态框） |
| `choice` / `decision` / `merge` | `state` / `activity` | 菱形判断节点，`label` 显示在右上 |
| `fork` / `join` | `state` / `activity` | 粗黑同步条，`orient: "v"` 可竖放 |
| `action` / `box` | `activity` / `package` | 圆角动作或模块框，`sub` 放等宽副标题 |
| `class` / `interface` / `abstract` / `enum` | `class` | `stereotype`（覆盖构造型）、`attrs: []`、`ops: []` |
| `entity` | `er` | `rows: [{ "key": "PK|FK|UK", "name": "col", "type": "VARCHAR(64)" }]` |
| `actor` / `usecase` | `usecase` | 线框小人 / 语义椭圆 |
| `component` / `port_provided` / `port_required` / `database` | `component` / `deployment` | UML 带插口组件 / 棒棒糖端口 / 数据库圆柱 |
| `artifact` / `device` | `deployment` | 带折角图标制品 / 3D 节点 |
| `note` | 全部网格图 | 折角琥珀便签，用 `kind: "anchor"` 虚线锚定目标节点 |

### 布线避坑 tips
- `at: [col, row]` 支持小数（如 `[0.5, 0]` 居中跨第 0–1 列），`dx`/`dy` 微调像素偏移。
- 同向出入边（如 `from_side: "bottom", to_side: "top"`）使用 `mid: <y>` 指定水平走廊坐标，保证绝对直角正交。
- ER 图中注释线请显式写 `"kind": "anchor"`，避免被自动套用 Crow's Foot 基数符号。
