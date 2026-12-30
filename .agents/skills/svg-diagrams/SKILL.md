---
name: svg-diagrams
description: Generate deterministic, publication-grade 1440px SVG architecture and UML 2.5 diagrams (TOGAF 4A blueprints, C4 containers, DDD hexagonal/context maps, plus UML sequence, state machine, swimlane activity, class, ER, use case, component, deployment, and package diagrams) using the shared svgkit / svgkit_uml engine. Use whenever creating or updating architecture docs, RFCs, or multi-diagram detailed design specs in this repository.
---

# Foundry SVG 架构与 UML 2.5 统一绘图技能

> 融合上游 [`roanbrasil/engineer-grade-agent-skills/skills/uml-diagrams`](https://github.com/roanbrasil/engineer-grade-agent-skills/tree/main/skills/uml-diagrams) 的 UML 2.5 建模方法与本仓库 [`docs/DIAGRAM_SPEC.md`](../../../docs/DIAGRAM_SPEC.md) 的 Enterprise Blueprint 视觉规范，**全仓库所有架构图与详细设计图统一通过确定性 Python 引擎生成 1440px 标准 SVG**。

---

## 1. 两类图与两个确定性引擎（共用 `scripts/svgkit.py`）

| 维度 | 适用图类型 | 单一事实源（源码） | 生成与校验命令 |
| --- | --- | --- | --- |
| **系统级架构蓝图** | TOGAF 4A（全景/范围/业务/数据/应用/技术流/部署视图/差距路线）、C4 容器图、DDD 战术六边形图、DDD 战略上下文映射图 | `docs/architecture/*.md` 表格 + [`scripts/generate-architecture-svgs.py`](../../../scripts/generate-architecture-svgs.py) | `make gen-arch-svgs && make check-arch-docs` |
| **详细设计 UML / ER 图** | 时序图 `sequence`、状态机图 `state`、泳道活动图 `activity`、类图 `class`、ER 图 `er`、用例图 `usecase`、组件图 `component`、部署图 `deployment`、包图 `package` | 同目录 `*.uml.json` 声明式规格 + [`scripts/svgkit_uml.py`](../../../scripts/svgkit_uml.py) / [`scripts/generate-uml-svgs.py`](../../../scripts/generate-uml-svgs.py) | `make gen-uml-svgs && make check-uml-svgs` |

**铁律**：
1. **源码入仓，严禁手改 `.svg`**：4A 图改 Markdown 表格或生成器；UML/ER 图改 `*.uml.json` 后跑生成器。
2. **统一 1440px Enterprise Blueprint 视觉**：所有图共享顶栏渐变（`id="hdr-grad"`）、右上角 3 枚胶囊（`视角` / `方法` / `编号: ARCH-*` 或 `UML-*`）、9 色克制语义色板、纯白叶子节点与底部图例栏（`图例：`）。
3. **代码事实驱动**：参与者名、状态枚举、方法名、表名、约束必须核对仓库真实代码，不得虚构。

---

## 2. 选图决策树（为正确的问题选正确的图）

```text
你要回答什么问题？
├── 系统级立项、边界、能力、数据权威源、应用主责、技术选型、部署分区
│   └── 维护 docs/architecture/00..05*.md -> make gen-arch-svgs
├── 软件宏观边界与分层（容器、六边形 DIP、限界上下文关系）
│   └── 维护 docs/architecture/06-software-design.md (06a/06b/06c)
└── 详细设计 / RFC（通常由 2–4 张 UML/ER 图组合回答）
    ├── 跨对象/服务按时间顺序的消息交互、鉴权/CAS/异常分支 → sequence（时序图）
    ├── 聚合/单据/任务生命周期状态迁移与守卫条件           → state（状态机图）
    ├── 跨角色审批、并行分叉/汇合与泳道职责划分             → activity（泳道活动图）
    ├── 核心领域实体、接口端口、组合/聚合/实现关系          → class（类图）
    ├── 物理表、主外键、唯一索引与基数（1 / 0..*）         → er（ER 图）
    ├── 角色 × 系统功能边界与 «include»/«extend»            → usecase（用例图）
    ├── 模块可替换组件与端口装配                            → component（组件图）
    ├── 物理/容器节点与制品部署映射                         → deployment（部署图）
    └── 代码包层级与静态依赖方向                            → package（包图）
```

---

## 3. 详细设计 SVG 标准作业流程（5 步闭环）

1. **选组合套餐**：先读 [`references/foundry-detail-design-combo.md`](references/foundry-detail-design-combo.md)，按场景选择 2–4 张图组合（不要无脑堆砌全部图类型）。
2. **核对代码真源**：用 `rg` / `read_file` 核对模块真实类型、状态常量、SQL/CAS 条件、迁移表结构与挂接的 `APP-*` / `CAP-*` / `ENT-*` / `INT-*` ID。
3. **编写 `*.uml.json` 规格**：
   - 参考 [`references/spec-schema.md`](references/spec-schema.md) 与 [`examples/`](examples/) 下 9 种图类型的真实样例；
   - 将详设图放在对应文档旁的 `diagrams/` 目录（如 `docs/diagrams/<topic>/<name>.uml.json`），给每张图分配仓库内唯一的 `code`（如 `UML-SEQ-02`、`UML-STM-02`），并在 `refs` 中挂接上游 4A ID；
   - 遵循 [`references/uml-notation-and-antipatterns.md`](references/uml-notation-and-antipatterns.md) 的建模原则（必画激活条、必画失败/并发分支、关联必标基数、类图只画核心决策类）。
4. **生成与确定性校验**：
   ```bash
   make gen-uml-svgs && make check-uml-svgs
   ```
   并在 Markdown 文档中以相对路径嵌入生成的 SVG：`![标题](diagrams/<name>.svg)`。
5. **Playwright 全幅视觉验收**：用 Playwright Chromium 将新生成 SVG 按 `viewBox` 原尺寸渲染为 PNG（输出到 `$TMPDIR` 或会话 scratch 目录，**不要写进仓库**），逐张目检确认：
   - 零文字截断或撞框；
   - 零连线穿卡、零标签互相覆盖；
   - 状态名/参与者名在组合的多张图间完全一致。

---

## 4. 按需查阅参考资料

- 视觉规范速查与完整规范：[`references/diagram-design-spec.md`](references/diagram-design-spec.md)（完整源在 [`docs/DIAGRAM_SPEC.md`](../../../docs/DIAGRAM_SPEC.md)）
- `*.uml.json` 全字段 Schema 参考：[`references/spec-schema.md`](references/spec-schema.md)
- UML 2.5 记法、关系语义与反模式清单：[`references/uml-notation-and-antipatterns.md`](references/uml-notation-and-antipatterns.md)
- 详细设计「多图组合」标准套餐与跨图一致性规则：[`references/foundry-detail-design-combo.md`](references/foundry-detail-design-combo.md)
- 全部 9 种图类型的真实 Foundry 样例：[`examples/`](examples/)
