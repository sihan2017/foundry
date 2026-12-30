# Foundry 架构设计图规范（Diagram Specification）

> **定位**：本仓库所有系统架构图（TOGAF 4A / C4 / DDD）与详细设计图（UML 2.5 / ER）的唯一 SVG 设计规范（与 [DESIGN.md](../DESIGN.md) 和 [COMPONENT_SPEC.md](COMPONENT_SPEC.md) 并列）。
> **单一事实源**：
> - 共享 SVG 基元引擎：[`scripts/svgkit.py`](../scripts/svgkit.py)
> - 4A / C4 / DDD 蓝图生成器：[`scripts/generate-architecture-svgs.py`](../scripts/generate-architecture-svgs.py)（`make gen-arch-svgs`）
> - 4A 自动化校验器：[`scripts/check-architecture-docs.py`](../scripts/check-architecture-docs.py)（`make check-arch-docs`）
> - UML 2.5 / ER 声明式引擎与校验器：[`scripts/svgkit_uml.py`](../scripts/svgkit_uml.py)、[`scripts/generate-uml-svgs.py`](../scripts/generate-uml-svgs.py)（`make gen-uml-svgs && make check-uml-svgs`）
> - AI 绘图技能入口：[`.agents/skills/svg-diagrams/SKILL.md`](../.agents/skills/svg-diagrams/SKILL.md)
> - 视觉基础色彩：[DESIGN.md](../DESIGN.md)

---

## 1. 核心原则（铁律）

1. **图与条目同源，禁止手工改图**：所有架构图均从 `docs/architecture/*.md` 的 ID 表格解析生成；严禁直接手工编辑 `docs/architecture/diagrams/*.svg`。
2. **先结构语义，后视觉装饰**：每一条线、每一种边框、每一种底色都必须表达明确的架构语义（基线 vs 外部边界、已确认 vs 未知/待决、横切 vs 主分层）。
3. **克制色块，纯白叶子**：饱和色仅用于编号徽章、`▎` 竖条、边框与连线；承载密集文字的叶子组件块一律保持纯白底色，确保印刷与演示级可读性。
4. **分层纯净**：业务图严禁出现库表、中间件、协议与框架名词；数据图严禁出现物理表名与列类型（由校验脚本强制检查）。

---

## 2. 标准画布与四段式版式骨架

| 区域 | 尺寸 / 比例 | 规范说明 |
| --- | --- | --- |
| **画布视口** | `viewBox="0 0 1440 H"` | 固定宽度 `1440px`，高度 `H` 推荐 `780`–`860px`（适配 16:10 幻灯片与文档全宽预览） |
| **执行顶栏** | `y: 0..78px` | 顶部 `4px` 线性渐变条（`id="hdr-grad"`：`#1e3a8a → #4353ff → #0e7490`）；左侧主标题 `21.5px` + 一句话模式副标题 `11.8px`；右侧 3 枚元数据胶囊：`视角: <视角>`、`方法: TOGAF 4A`、`编号: ARCH-XX` |
| **主分层栈** | 左侧约 `78%` | 自上而下按抽象层级排列，严格遵循 4 级嵌套：`Layer Band` → 左侧编号索引栏 → `▎` 子域分组框 → 纯白 `Leaf Brick` |
| **横切侧边栏** | 右侧约 `18%–22%` | 通高垂直框（`cross_rail`），标注 `横切 01–0X`，承载治理门禁、规则/指标、数据标准、授权/审计或 `ADR`/`ASM` 面板 |
| **底座标准/工具链** | 可选，`56–96px` | 全景图放置 3 块深蓝标准底座（管理/数据/交付）；技术图放置深色工程交付工具链条 |
| **图例与出处底栏** | 底部 `42px` | 必须以 `图例：` 开头，列出实线（基线组件）、虚线（外部边界/可选分区）、琥珀底（待决/未知项）；右侧附 `make gen-arch-svgs · make check-arch-docs` |

### 四级嵌套规范（主分层栈）

1. **Layer Band（浅色分层带）**：柔和语义浅底 + `1.3px` 同色系边框 + `8px` 圆角 + 轻阴影（`card-shadow`）。
2. **Left Layer-Index Rail（左侧编号索引栏）**：宽 `146px`（紧凑场景 `134px`），含实心圆角编号徽章（`01`–`05`）、层名称（`13px` 加粗）及 2 条简短职责要点（`· ...`）。
3. **Sub-Domain Group Box（子域分组框）**：标题前统一带 `3.5px × 13px` 饱和色竖条 `▎`，支持实线（边界内）与虚线（外部边界/可选）。
4. **Leaf Brick（叶子组件块）**：纯白底 `#ffffff`、`1px` 细边框、`5px` 圆角；短 ID 徽章使用等宽字体，说明文字紧致清晰。

---

## 3. 语义色板（Enterprise Blueprint Palette）

| 语义角色 | 强调色（徽章 / 描边） | 浅底色（Layer Band） | 边框色 | 适用场景 |
| --- | --- | --- | --- | --- |
| Sky 蓝 | `#1d4ed8` | `#eff6ff` | `#bfdbfe` | 展现消费层、业务能力、核心对象、主数据 |
| Cyan 青 | `#0e7490` | `#ecfeff` | `#a5f3fc` | 逻辑数据域、价值流、授权横切、分布式缓存/消息 |
| Indigo 靛 | `#4353ff` | `#eef2ff` | `#c7d2fe` | 集成矩阵、智能协作、工程工具链强调 |
| Amber 暖金 | `#b45309` | `#fefce8` | `#fde68a` | 核心聚焦层（业务能力/应用组件域）、外部边界、待决 `ADR`、未知 `NFR` |
| Emerald 翠绿 | `#047857` | `#ecfdf5` | `#a7f3d0` | 存储层、已闭环基线、已采纳 `ADR`、自动化门禁通过 |
| Violet 紫 | `#6d28d9` | `#f5f3ff` | `#ddd6fe` | 业务角色、身份认证、整洁架构内核、治理横切 |
| Rose 玫红 | `#be123c` | `#fff1f2` | `#fecdd3` | 「明确不做的事」边界红线、内网隔离警示（`8888 仅内网`） |
| Slate 灰 | `#334155` | `#f8fafc` | `#cbd5e1` | 事实基线、安全审计、假设项、通用外环 |
| Navy 深蓝 | `#0f2557` | — | — | 图编号徽章、全景标准底座、技术图工具链底条 |

画布背景固定 `#f8fafc`，主文字 `#0f172a`，次文字 `#334155`，辅助说明 `#64748b`。

---

## 4. 边界语义、连线与矢量图标

### 4.1 边框与底色语义
- **实线框**：系统边界内核心基线组件。
- **虚线框（`stroke-dasharray="5,3.5"` 或 `"6,4"`）**：系统边界外外部系统、外部权威源、分布式可选形态或网络安全分区（DMZ / 应用区 / 数据区 / 中间件区）。
- **琥珀浅底框（`#fefce8`）**：待人类拍板的 `ADR` 或缺少依据标注为「未知」的 `NFR` / 副本数 / 容灾指标。

### 4.2 连线规范
- **分层蓝图**（阶段 1/2/3）：优先依靠上下对齐、编号索引与右侧「横切栏」表达依赖，避免跨层蛛网交叉线。
- **拓扑与上下文图**（阶段 0/4b）：统一使用直角正交（Manhattan）折线 + 小箭头标记；协议与端口标签（如 `HTTPS / HTTP`、`/* 静态`、`内网 :8888`、`PG :5432`、`Redis :6379`）以白底胶囊形式骑在层间**空白中线**上，严禁压住虚线边框或被后续绘制的容器遮挡。

### 4.3 矢量图标规范
- 统一 `24×24` 逻辑视口、`fill="none"`、`stroke-width="2"`、圆角端点（`linecap="round"` / `linejoin="round"`）。
- 内置图标集：`db`（数据库圆柱）、`shield`（网关/护栏盾牌）、`server`（应用节点机架）、`globe`（外部客户端/前端）、`layers`（分层/内核）、`bolt`（缓存/消息/外部模型）。

---

## 5. 排版阶梯与防截断规则

- **无衬线字体栈**：`-apple-system, BlinkMacSystemFont, "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Segoe UI", sans-serif`
- **等宽字体栈**（ID 徽章、模块名、端口、命令）：`ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace`

| 层级 | 字号 | 字重 | 用途 |
| --- | --- | --- | --- |
| T1 图标题 | `21.5px` | `700` | 顶栏主标题 |
| T2 分层/分组标题 | `11.4px–13.5px` | `700` | Layer Band 名称、`▎` 子域标题、横切栏标题 |
| T3 叶子卡片 | `10.0px–11.2px` | `600` | 组件名、能力名、业务对象名 |
| T4 徽章/说明/图例 | `8.0px–9.8px` | `400–600` | ID 胶囊、职责副文案、脚注与图例 |

- **CJK 宽字符估算与防截断**：生成器按全角 `1.88x`、半角大写 `1.16x`、普通小写 `0.92x` 计算像素宽度。主标题应优先精炼或按宽度自适应缩小字号，避免出现截断省略号或文字触边。

---

## 6. 专项图范式（技术流架构 / C4 容器 / DDD 六边形）

除标准分层蓝图外，以下三类工程视角必须使用对应的专业视觉语法：

1. **技术架构流视图（`04a-technology-architecture.svg`）**：
   - 采用「客户端触点 → 入口/网关区（虚线可选）→ Gin 中间件管线（箭头链）→ 核心运行时 2×2 引擎子域 → 主库/任务队列/双模式驱动」完整链路，禁止只画互不相连的扁平文字卡。
   - 引擎到存储/队列/协同层之间必须使用带协议标签的正交连线（如 `SQL / GORM uow`、`pgx DDL`、`Outbox / Job`、`KV / RL / Cancel`）。
   - 底部必须配备深色 `CI/CD 与工程质量流水线` 箭头条。
2. **C4 系统容器视图（`06a-c4-container.svg`）**：
   - 严格区分 `[Person]`（深蓝轮廓卡）、`[Container: <tech>]`（蓝色/青色/翠绿头卡，虚线表示 Distributed 可选）与 `[External Software System]`（灰头虚线卡）。
   - 使用虚线系统边界框住内部容器，并附专用 `C4 图例：`。
3. **DDD 战术六边形/整洁架构（`06b-ddd-hexagonal-clean.svg`）**：
   - 采用全宽三栏结构与顶部依赖铁律条：「主动适配器（Driving）→ `application` 用例层（含 `Input Ports`）→ `domain` 纯核心（Aggregate 战术要素 + `Output Ports`）◂┄ 被动适配器（Driven，虚线依赖反转 DIP）」。
   - 底部通栏标注 `bootstrap/app.go` 组合根装配与 `server/internal/arch_test.go` 零白名单静态门禁。
4. **DDD 战略上下文映射图（`06c-ddd-context-map.svg`）**：
   - 采用零交叉平面拓扑展示 8 个限界上下文与外部上下游系统，显式标注 `INT-*`、`U/D`、`OHS`（开放主机）、`PL`（发布语言）、`ACL`（防腐层）、`Outbox`、`Tx-Sync`（同事务同步审计）与 `SK`（共享内核）。
   - 右侧附战略域分级（Core / Supporting / Generic）与 Context Map 缩写速查。

5. **详细设计 UML 2.5 / ER 声明式图（`*.uml.json` → `*.svg`）**：
   - 共用 `scripts/svgkit.py` 的 1440px 画布、顶栏渐变、语义色板与图例底栏（顶栏方法胶囊为 `方法: UML 2.5`，编号胶囊为 `编号: UML-*`，可选 `refs` 挂接上游 4A ID）。
   - 支持 9 种图类型：`sequence`（时序图）、`state`（状态机图）、`activity`（泳道活动图）、`class`（类图）、`er`（Crow's Foot ER 图）、`usecase`（用例图）、`component`（组件图）、`deployment`（3D 节点部署图）、`package`（包依赖图）。
   - 多图组合套餐、Schema 契约与 9 份 Foundry 真实样例统一维护在 [`.agents/skills/svg-diagrams/`](../.agents/skills/svg-diagrams/SKILL.md)。

---

## 7. 自动化门禁与视觉验收闭环

1. **生成与结构校验**（每次修改架构文档或 `*.uml.json` 后必跑）：
   ```bash
   make gen-arch-svgs && make check-arch-docs
   make gen-uml-svgs && make check-uml-svgs
   ```
   `scripts/check-architecture-docs.py` 与 `scripts/generate-uml-svgs.py --check` 自动验证以下图规范不变量：
   - 本规范文档 `docs/DIAGRAM_SPEC.md` 存在；
   - 每篇 `docs/architecture/*.md` 均嵌入至少一张 `diagrams/*.svg` 且文件存在、XML 合法；
   - 每张 SVG 的 `viewBox` 宽度为标准 `1440`；
   - 每张 SVG 包含标准顶栏渐变（`id="hdr-grad"`）、编号胶囊（`编号: ARCH-` 或 `编号: UML-`）与底部图例栏（`图例：`）；
   - `01-business-architecture.svg` 与 `02-data-architecture.svg` 通过分层纯净度禁词校验；
   - 所有 `*.uml.json` 通过 Schema 校验且与磁盘 `*.svg` 零漂移。
2. **视觉目检闭环**：凡新增详设图或修改 `scripts/svgkit*.py` / `scripts/generate-architecture-svgs.py` 版式逻辑后，须使用 Playwright Chromium 按原尺寸渲染 PNG 并人工/AI 目检四边、连线标签与卡片间距，确保零重叠、零遮挡、零越界。
