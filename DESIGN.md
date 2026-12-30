---
version: "1.0"
name: foundry-design-system
theme: "Enterprise Crisp"
description: "Modern enterprise application foundation built on a crisp ice-white canvas (#f5f8fc), elevated pure-white cards with subtle dual-layer shadows, deep navy ink (#0d253d), and a single electric-indigo interactive accent (#4353ff). Designed to host both daily business applications (Workspace domain) and platform governance modules (Platform domain) under one calm, high-density visual grammar."

colors:
  light:
    canvas: "#fafbfd"
    surface: "#ffffff"
    surface-subtle: "#f4f6fa"
    surface-hover: "#eef2f7"
    surface-active: "#eef2ff"
    sidebar: "#ffffff"
    sidebar-active: "#eef2ff"
    sidebar-active-fg: "#3544e8"
    ink: "#0f172a"
    ink-secondary: "#334155"
    ink-muted: "#64748b"
    primary: "#4353ff"
    primary-hover: "#3544e8"
    on-primary: "#ffffff"
    border: "#e6ebf2"
    border-strong: "#cfd8e3"
    input: "#d8e0eb"
    ring: "#4353ff"
    success: "#0e8a5f"
    success-bg: "#e7f8f2"
    warning: "#c2640c"
    warning-bg: "#fef4e6"
    danger: "#d92d4a"
    danger-bg: "#fef0f3"
    info: "#1d6ce0"
    info-bg: "#edf5ff"
  dark:
    canvas: "#0b1120"
    surface: "#11192c"
    surface-subtle: "#18233a"
    surface-hover: "#1f2d49"
    surface-active: "#1d274d"
    sidebar: "#0e1526"
    sidebar-active: "#1e2c54"
    sidebar-active-fg: "#a5b0ff"
    ink: "#edf2fa"
    ink-secondary: "#a2b3cc"
    ink-muted: "#6e82a0"
    primary: "#6c7aff"
    primary-hover: "#828eff"
    on-primary: "#ffffff"
    border: "#1e2c45"
    border-strong: "#2e4060"
    input: "#263654"
    ring: "#6c7aff"
    success: "#34d399"
    warning: "#fbbf24"
    danger: "#fb7185"
    info: "#60a5fa"

typography:
  font-sans: "'Inter', -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', sans-serif"
  font-mono: "ui-monospace, 'SFMono-Regular', 'JetBrains Mono', Menlo, Monaco, Consolas, monospace"
  page-title:
    fontSize: 20px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.02em
  section-title:
    fontSize: 14px
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.01em
  body:
    fontSize: 13.5px
    fontWeight: 400
    lineHeight: 1.5
  table-head:
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.3
  caption:
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
  kpi-figure:
    fontSize: 24px
    fontWeight: 600
    lineHeight: 1.1
    letterSpacing: -0.03em
    fontVariantNumeric: tabular-nums

rounded:
  sm: 5px
  md: 8px
  lg: 10px
  card: 11px
  full: 9999px

spacing:
  page-x: 20px
  page-y: 16px
  section-gap: 16px
  card-padding: 16px
  grid-gap: 12px
  topbar-height: 52px
  sidebar-width: 244px

elevation:
  card-light: "0 1px 2px rgba(13, 37, 61, 0.04), 0 4px 12px rgba(13, 37, 61, 0.025)"
  card-dark: "0 1px 2px rgba(0, 0, 0, 0.28)"
  float-light: "0 12px 32px rgba(13, 37, 61, 0.12), 0 2px 6px rgba(13, 37, 61, 0.05)"
  float-dark: "0 14px 40px rgba(0, 0, 0, 0.55)"

motion:
  ease-out: "cubic-bezier(0.23, 1, 0.32, 1)"
  ease-in-out: "cubic-bezier(0.77, 0, 0.175, 1)"
  ease-drawer: "cubic-bezier(0.32, 0.72, 0, 1)"
  duration-press: "120ms"
  duration-fast: "160ms"
  duration-base: "220ms"
  duration-panel: "280ms"
  duration-row-flash: "900ms"
  reduced-motion: "Remove movement, scale, and loops; keep opacity/color state cues"

components:
  page-header: "Title + optional subtitle left, max 2-3 primary/outline actions right"
  data-table-shell: "Fixed viewport height container with sticky thead and inner vertical scroll; row actions capped at 2-3 primary actions + More dropdown"
  split-workspace: "Left fixed-width tree/list pane (236-260px) + right fluid main workspace"
  detail-drawer: "Right-side Sheet (480-580px) for all forms >3 fields, multi-tab configs, pickers, and read-only detail views; centered Dialog reserved strictly for ConfirmDialog and <=3 simple-field quick prompts"
  domain-switcher: "56px Spatial App Rail + flush sticky collapsible secondary sidebar (default collapsed in Workspace, default expanded in Platform Console, zero gap)"
  dual-mode-workspace: "Users toggle freely between Direct UI (tables, KPI cards, charts) and AI Copilot (embedded Eino Agent workbench or right-side Copilot drawer) with human-in-the-loop approval cards for write actions"
---

# DESIGN.md — Foundry 企业应用基座设计规范

> 单一视觉与交互事实源。所有在 Foundry（`go-react-admin`）之上生长的业务模块、动态台账与底座页面都必须遵守本规范；实际 CSS 变量定义见 `web/admin/src/styles/theme.css` 与 `web/admin/src/styles/motion.css`。

## 1. Visual Theme & Positioning

`go-react-admin` 不是一次性拼凑的运维后台，而是承载企业多条业务应用持续生长的**统一应用基座**。整体采用 **Enterprise Crisp** 视觉语言：

- **浅色模式（默认）**：清透冰白画布 `{colors.light.canvas}` 托起纯白卡片 `{colors.light.surface}`，以深海军墨 `{colors.light.ink}` 取代生硬纯黑，用单一商业靛蓝 `{colors.light.primary}` 作为所有主操作、选中态与焦点信号。彻底告别传统 OA 蓝的沉重感，同时保留商业级交付的可信度与分量。
- **深色模式**：深海夜空底色 `{colors.dark.canvas}` + 清晰层级表面 `{colors.dark.surface}` + 提亮靛蓝 `{colors.dark.primary}`，杜绝发灰糊成一片的低对比度面板。
- **高信息密度与克制层次**：全宽流式布局（`fluid`），依靠清晰 1px 细线 `{colors.light.border}` 与极克制双层微影 `{elevation.card-light}` 建立层次，不靠大留白或装饰性彩色块撑场面。

## 2. Color Palette & Semantic Roles

所有业务代码严禁写死 hex 颜色，统一使用 Tailwind 语义类（底层绑定 `theme.css` CSS 变量）：

| 语义用途 | Tailwind 类 | Light 值 | Dark 值 | 规则说明 |
| --- | --- | --- | --- | --- |
| 页面画布 | `bg-background` | `{colors.light.canvas}` | `{colors.dark.canvas}` | 仅用于主画布背景 |
| 卡片 / 面板 | `bg-card` | `{colors.light.surface}` | `{colors.dark.surface}` | 承载 KPI、表格、表单、分栏面板 |
| 弱化底色 / 表头 | `bg-muted` | `{colors.light.surface-subtle}` | `{colors.dark.surface-subtle}` | 粘性表头、筛选条底色、次级块 |
| 主文字 | `text-foreground` | `{colors.light.ink}` | `{colors.dark.ink}` | 标题、核心数据、正文 |
| 次文字 / 说明 | `text-muted-foreground` | `{colors.light.ink-muted}` | `{colors.dark.ink-muted}` | 副标题、辅助说明、表头标签 |
| 品牌主色 | `bg-primary` / `text-primary` | `{colors.light.primary}` | `{colors.dark.primary}` | 单页主 CTA、选中高亮、焦点环 |
| 边框 | `border-border` | `{colors.light.border}` | `{colors.dark.border}` | 所有卡片、表格、分割线统一 1px |
| 语义状态 | `text-success` / `warning` / `destructive` / `info` | 见 frontmatter | 见 frontmatter | 仅用于状态点、徽章、校验与危险操作 |

## 3. Typography & Numeric Discipline

- **字体栈**：`{typography.font-sans}`（英文/数字优先 Inter，中文无缝回落系统无衬线）；编码、ID、权限码、接口路径、日期时间一律使用 `{typography.font-mono}`（`font-mono`）。
- **数字对齐**：所有 KPI 指标、表格数值、分页统计必须启用 `tabular-nums`，确保纵向列严格对齐不抖动。
- **标题克制**：页面主标题固定 `text-xl font-semibold tracking-tight`（`20px`），区块标题 `text-sm font-semibold`（`14px`），不出现营销型超大字号。

## 4. App Shell & Dual-Domain Architecture

为了让未来长在基座上的业务应用与平台治理互不干扰，外壳遵循三项硬结构：

1. **双域硬切分（Workspace vs Platform）**
   - **业务工作区（Workspace）**：承载日常工作台、待办审批、挂载的业务应用与动态业务台账。普通用户默认且仅进入此域。
   - **平台管理（Platform）**：承载组织人员、角色权限策略、OIDC/SSO、动态模型设计、审计日志与异步任务。仅对拥有对应治理菜单权限的用户开放域切换器。
2. **顶栏零噪音（52px 固定高度）**
   - 左侧：折叠按钮 + 当前域徽章 + 面包屑。
   - 右侧：仅保留全局命令搜索（`⌘K`）与高频域切换/快捷入口；**语言切换与浅/深色外观切换收敛在侧栏左下角账号菜单内**，不在顶栏堆砌杂项图标按钮。
3. **品牌门面（Sign In）**
   - 桌面端采用左右分栏：左侧深海军网格品牌画布（阐明基座能力边界），右侧高对比度认证卡片（企业 SSO 与本地登录层次分明）。

## 5. Business Page Primitives（长业务的标准积木）

所有新业务页面优先拼装 `web/admin/src/components/workspace/` 下的标准原语，避免单文件巨石化：

- **`PageHeader`**：统一页面标题、副标题、右侧主操作区（最多 1 个 `default` 主按钮 + 1~2 个 `outline` 次操作）。
- **`DataTableShell`**：**一屏定高、表内纵向滚动**容器（配合 `Main fixed` 使用），粘性表头（`sticky top-0`）+ 顶部 `FilterBar` + 底部固定分页条，禁止长列表拖垮整页滚动。
- **`RowActions`**：表格行操作列固定展示最多 **2~3 个高频动作**（如「详情 / 编辑」），其余次要或破坏性操作统一收纳进 `···` 更多下拉菜单。
- **`SplitWorkspace`**：左树右表或左列表右详情的标准分栏容器，左右各自独立滚动。
- **`DetailDrawer`**：统一右侧抽屉（查看详情 / 轻量编辑），不破坏背后表格筛选与滚动位置。
- **`MetricCard`**：高密度指标卡，含标签、状态徽章、`tabular-nums` 主数值与辅助说明。

## 6. Do's and Don'ts

### Do
- 使用 `theme.css` 定义的语义变量与 Tailwind token；浅色/深色模式必须成对验证。
- 列表页默认使用 `Main fixed` + `DataTableShell` 保持一屏定高表内滚动。
- 危险操作（删除、停用、重置、熔断放行）必须配合 `ConfirmDialog` 二次确认。
- 涉及手工回填或外部集成（API Key、OIDC Secret、回调地址）的界面必配一键复制与显式刷新/重置入口。
- 所有用户可见文案必须双语录入 `zh-CN.ts` 与 `en-US.ts`。

### Don't
- **禁止重新引入多套调色板（如 `classic`/`enterprise` 分叉）或 `enterprise:` 条件变体**——系统只有一套 Enterprise Crisp 设计语言（Light / Dark）。
- **禁止在业务组件里硬编码 hex 色值**（如 `#1956a9`、`#f3f6fb`）。
- **禁止在表格行操作列平铺 4 个以上按钮**；低频和危险动作必须进 `More` 菜单。
- **禁止使用大留白窄容器做业务列表页**（`Main` 默认全宽 `fluid`）。
- **禁止使用装饰性彩虹渐变背景或大号营销卡片**。
- **禁止暴露未实现控件或占位假按钮**。

## 7. Interaction, Loading & Motion Contract

> 静态视觉由第 1–6 节定义，动态行为与交互底线由本节统一约束；CSS 动效变量定义见 `web/admin/src/styles/motion.css`。

### 7.1 Loading 分层契约（诚实加载，零 CLS）

| 场景 | 触发条件 | 规定表现 | 禁止项 |
| --- | --- | --- | --- |
| **路由级切换** | TanStack Router `pending` | 顶栏 `2px` `--primary` 进度线（`NavigationProgress`），未就绪前不假装 100% | 整屏遮罩白屏、营销式开场唤醒页 |
| **首载（`isLoading`）** | 容器尚无数据且耗时 >200ms | **同构骨架**：`DataTableShell` 渲染真实列数与行高骨架、`MetricCard` 保持固定高度骨架 | 通用随机高度骨架导致数据到位后布局跳动 |
| **重取数（`isFetching`）** | 翻页、筛选、切班次/时间窗、手动刷新 | 保留原框架不销毁，容器顶部出现 `2px` 细进度线 + 触发按钮自持忙态；数据到位仅做 `180ms` opacity 淡入，**禁止位移** | 静默刷新只改时间戳；筛选一次闪回整块骨架 |
| **按钮/表单提交** | `mutation.isPending` | **触发控件自身**显示 Spinner + 保持原宽度与文案 + `aria-busy="true"` + 禁用防连点 | 提交后按钮宽度跳变；隐藏文案只剩图标 |
| **外部/iframe 嵌入** | 宿主内嵌子系统 | 宿主自带加载骨架 + 超时提示 +「新窗口打开」兜底出口 | 长时间纯白无反馈 |
| **AI Copilot 流式** | Agent 思考/工具调用/流式输出 | 工具调用用不定进度条 + 步骤点状态；运行中发送按钮切换为「停止」；审批卡带显式态与操作结果回写 | 流式过程中禁止用户中断；禁用态仅降整块 opacity 发虚 |

### 7.2 四态完备与反馈层级

每个数据视图必须显式覆盖 **Loading / Empty / Error / Populated** 四态：

- **Empty**：给出业务语义说明与下一步动作（筛选无结果给「重置筛选」，无数据给主 CTA），禁止裸露 `"No data"`。
- **Error**：展示可读错误原因、`requestId`（`font-mono`）与显式「重试」按钮；表单校验错误就地贴字段显示，提交失败自动聚焦首个错误项。
- **口径与降级显式化**：草稿未提交、只读保护、覆盖度不全、数据源降级或无可比基线时，在标题、指标卡（`MetricCard.statusNote`）或表顶 Banner 显式标注，不静默兜底。
- **反馈就近优先**：
  - 单行更新/审批/保存：目标行执行一次克制高亮回落（`motion-row-flash`，`900ms` 浅色渐隐），避免迫使视线跳向角落。
  - 跨区域结果、复制成功、异步队列受理与异常告警：使用全局唯一根 `<Toaster />`（Sonner），异步操作优先 `toast.promise`。
  - 危险操作（删除、停用、吊销、熔断放行）：强制 `ConfirmDialog` 二次确认。

### 7.3 Hover、触屏与数据色铁律

- **交互暗示克制**：卡片 hover 仅切换 `--border-strong` + 微幅阴影；表格行 hover 仅切换 `bg-muted/50`；**日常业务卡片禁止 hover 上下弹跳**。
- **数据色保护铁律**：底色本身承载业务或状态语义的元素（状态徽章、风险标签、热力格、进度条、图表点），**hover 严禁覆写底色**，仅允许 `inset` 描边、阴影或节点半径微放大。
- **不以移动破坏命中**：hover 动效不得改变邻近元素布局或移走自身点击热区；涉及位移的 hover 必须包裹在 `@media (hover: hover) and (pointer: fine)` 中，防止触屏粘滞。
- **高频动作不纯悬停隐藏**：表格行主操作保持可见（遵循 `RowActions` 2–3 项 + `More` 下拉），不把核心动作藏在 `:hover` 才显形。

### 7.4 动效分级、Token 与工程红线

按交互频率做硬切分：

| 频率 / 场景 | 策略 |
| --- | --- |
| **极高频 / 键盘触发**（`⌘K` 命令面板、快捷键切 Tab、行选中） | **零动效（0ms）**，瞬时响应 |
| **高频办公交互**（按钮按压、Popover、Select、Dropdown、Tooltip） | `100–200ms`，克制减速，**禁止列表子项 stagger** |
| **容器/浮层切换**（`DetailDrawer`、Dialog、Toast） | 进入 `220–280ms`，退出比进入快（`160–200ms`）；一容器一入场，不对抽屉内子项二次 stagger |
| **常开监控驾驶舱**（仅显式声明为 Monitoring/Live 的独立视图） | 允许低频常驻状态动效（周期 `≥ 7s`），且页面离屏/隐藏自动暂停；**普通业务页零常驻动效** |

**标准 Motion Tokens（`motion.css` 唯一定义，禁止业务侧自造曲线）**：

- `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`（入场、退场、状态展开默认曲线；**严禁 UI 使用 `ease-in` 与弹簧回弹**）
- `--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1)`（屏内元素位置/尺寸切换）
- `--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1)`（`DetailDrawer` / `Sheet` 滑入滑出）
- `--duration-press: 120ms`（按钮 `:active` 轻按 `scale(0.98)`）
- `--duration-fast: 160ms`（hover、tooltip、小弹层、退出）
- `--duration-base: 220ms`（dropdown、dialog、内容淡入）
- `--duration-panel: 280ms`（drawer、sheet 入场）

**工程红线**：

1. **只动合成属性**：默认只过渡 `transform` / `opacity`（以及颜色/边框/阴影）；**严禁 `transition: all`**，严禁动画 `width/height/top/left/margin`（折叠面板高度除外）。
2. **严禁 `scale(0)`**：浮层入场从 `scale(0.96)` + `opacity: 0` 起步，并对齐触发点 `transform-origin`。
3. **可打断**：高频触发项（Toast、开关、Tab、筛选）使用 CSS `transition` 而非重启式 `keyframes`。
4. **全局 `prefers-reduced-motion: reduce`**：底座统一收敛——移除位移动效、缩放与常驻循环，仅保留必要的 `opacity`/颜色状态反馈。

### 7.5 键盘、表单与抗压基线

- **焦点可见**：全站保留 `:focus-visible` 焦点环，禁止无替代方案的 `outline: none`；粘性表头与固定底栏不得遮挡焦点。
- **浮层滚动隔离**：所有 `DetailDrawer`、`Dialog` 滚动区统一设置 `overscroll-behavior: contain`。
- **防数字与文案抖动**：所有数值/分页/倒计时强制 `tabular-nums`；Flex/Grid 子项默认配 `min-w-0` + `truncate` / `break-words`，禁止靠 `zoom` 整体缩放适配小屏；按钮与标签不写死英文宽度，预留中英文切换 30% 弹性空间。
- **表单友好**：禁止拦截粘贴；未保存离开需提示；`<textarea>` 支持 `⌘/Ctrl + Enter` 提交；提交按钮保持可点直至请求发出，错误时聚焦首个出错字段。

## 8. New Business Module Checklist

基于本基座开发新业务模块时，按顺序核对：
1. 路由挂载在 `web/admin/src/routes/_authenticated/`，页面组件拆分至 `web/admin/src/features/<module>/`（单文件建议不超过 400 行）。
2. 在 `sidebar-data.ts` 声明路由归属域（`domain: 'workspace' | 'platform'`），并在后端 `RegisterPermissions` 登记菜单与接口权限。
3. 页面骨架使用 `PageHeader` + `DataTableShell` / `SplitWorkspace` / `MetricCard`，不重复手写表格外壳与分页条。
4. 核对四态完备（首载同构骨架、重取数 `isFetching` 顶部进度线、空态引导、错误态含重试与 `requestId`）与触发按钮 `loading` / `aria-busy` 反馈，无 `transition-all` 与数据色 hover 覆写。
5. 同时在浅色与深色模式下确认对比度与无横向溢出，再运行 `pnpm test`、`pnpm lint` 与 `make build-web`。
