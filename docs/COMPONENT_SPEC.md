# Foundry 组件库标准规范（Component Library Specification）

> **定位**：Foundry 企业应用基座的组件架构、行为契约与外观标准唯一规范。
> **关联单一事实源**：
> - 视觉 Token 与品牌语言：[DESIGN.md](../DESIGN.md) / `web/admin/src/styles/theme.css`
> - 工程红线与全栈约定：[AGENTS.md](../AGENTS.md)

---

## 1. 核心理念：四层叠放 × 双维度解耦

Foundry 前端组件体系拒绝“大杂烩式组件堆砌”，严格按 **四层架构（Layer 1 ~ Layer 4）** 与 **双维度解耦（Behavior 行为 × Appearance 外观）** 组织：

```
┌─────────────────────────────────────────────────────────────────────────┐
│  L4 · 视觉与微动效层 (Visual Craft & Motion)                             │
│  仅服务于信息层级与状态反馈：微浮阴影、过渡动画、企业网格氛围、图表色阶    │
├─────────────────────────────────────────────────────────────────────────┤
│  L3 · 业务模式与领域层 (Patterns & Domain Kits)                          │
│  components/workspace/* · components/pickers/* · components/layout/*    │
│  一屏定高表壳、行动作收敛、左树右表、详情抽屉、万级数据选择器、双域壳层    │
├─────────────────────────────────────────────────────────────────────────┤
│  L2 · 自有基础组件层 (Owned UI Primitives — 源码完全归本项目所有)         │
│  components/ui/*                                                        │
│  将 L1 无样式行为与 Enterprise Crisp 外观 Token 通过 CVA 显式绑定        │
├─────────────────────────────────────────────────────────────────────────┤
│  L1 · 行为原语层 (Headless Behavior Primitives — 零样式第三方底座)       │
│  @radix-ui/react-* · @tanstack/react-table · cmdk · react-hook-form/zod │
│  只负责状态机、键盘导航、焦点陷阱、Portal 层级与 WAI-ARIA 无障碍语义      │
└─────────────────────────────────────────────────────────────────────────┘
```

### 三条不可突破的架构铁律
1. **禁止混装第二套完整设计体系**：严禁在 Foundry 中引入 Ant Design、MUI、Element、HeroUI 等外部完整样式体系。原语层（Radix）+ 源码自有层（`components/ui`）+ 业务模式层（`components/workspace`）就是完整的 Foundry 设计体系。
2. **行为必须下沉到 L1，业务层禁止裸造无障碍交互**：弹窗、抽屉、下拉菜单、选择器、气泡、开关、Tab 一律基于 Radix UI / `cmdk` 封装，禁止在业务页手写 `div onClick` 充当下拉菜单或模态框。
3. **外观必须收口到 Token + CVA，禁止零散覆盖**：业务组件不得硬编码 hex 色值，不得靠一串临时 Tailwind 类覆盖 L2 控件的基础高度、焦点环与阴影；通用变体缺失时，应回收到 L2 扩展变体而非在业务页打补丁。

---

## 2. 双维度契约标准（Behavior × Appearance）

任何进入 `components/ui/` 或 `components/workspace/` 的组件，都必须同时满足以下两份契约：

### 2.1 行为维度契约（Behavior Contract）

| 能力域 | 必须满足的行为标准 | 实现承载 |
| :--- | :--- | :--- |
| **键盘可达性** | 所有交互控件必须支持 `Tab` 聚焦、`Enter`/`Space` 触发、`Esc` 关闭浮层、方向键在菜单/Tab/选项列表内移动 | Radix Primitives / `cmdk` |
| **焦点管理** | 模态弹窗与抽屉打开时自动锁定焦点（Focus Trap），关闭后将焦点归还触发器；所有可聚焦元素必须保留 `focus-visible` 焦点环 | Radix Dialog / Sheet / `ring-ring/50` |
| **浮层与滚屏边界** | 浮层统一走 `Portal` 挂载至 `body`，防止被 `overflow-hidden` 的定高表格容器裁剪；表格内部滚动不得带动整页滚动 | Radix Portal + `DataTableShell` |
| **表单与校验** | 复杂表单使用 `react-hook-form` + `zod`（`Form` 组件）；出错字段自动标注 `aria-invalid="true"` 并就近展示清晰中文/英文提示 | `components/ui/form.tsx` |
| **异步与破坏性操作** | 提交态按钮自动 `disabled` 防止重复提交；删除、停用、重置、熔断放行必须经过 `ConfirmDialog` 二次确认 | `Button` + `ConfirmDialog` |
| **大数据量安全边界** | 超过 100 条数据的选择禁止平铺进普通 `Select`，必须使用支持服务端检索或树形懒筛的领域 Picker | `OrgTreeSelect` / `UserSelect` / `PermissionSelect` |

### 2.2 外观维度契约（Appearance Contract）

| 维度 | Foundry 统一标准 | 说明与反模式 |
| :--- | :--- | :--- |
| **统一控件高度阶梯** | `sm = 28px (h-7)` · `md = 32px (h-8, 列表/筛选默认)` · `default/lg = 36px (h-9, 表单/弹窗默认)` | 同排控件（输入框 + 下拉 + 按钮）必须等高，禁止 `h-8` 与 `h-10` 混排 |
| **表面层级（Surface Ladder）** | 画布 `bg-background` → 卡片/弹窗/抽屉 `bg-card` → 表头/次级块 `bg-muted` → 浮层菜单 `bg-popover` | 弹窗与抽屉必须使用 `bg-card` + `shadow-float`，禁止使用 `bg-background` 导致与冰白画布糊在一起 |
| **语义状态表达（Tonal Pill）** | 状态徽章采用**柔色半透明底 + 语义前景色 + 6px 状态圆点**（`success` / `warning` / `danger` / `info` / `neutral`） | 禁止在密集数据表中每行堆叠高饱和实心红/绿/橙色块造成视觉疲劳 |
| **字体与等宽对齐** | 标题 `font-semibold tracking-tight`，编码/ID/时间戳 `font-mono`，所有计数/KPI/分页/金额强制 `tabular-nums` | 禁止数字列未开 `tabular-nums` 导致翻页或刷新时视觉抖动 |
| **浅色 & 深色对等** | 每个新增样式必须同时在 `light` 与 `dark` 下保证 AA 级对比度，全部通过语义 CSS 变量驱动 | 禁止写死 `bg-white`、`text-black`、`border-gray-200` 或 hex 常量 |

---

## 3. 全量组件分层清单与使用规范

### 3.1 L2 自有基础组件层（`web/admin/src/components/ui/`）

| 类别 | 组件 | 底层行为原语 (L1) | Foundry 外观与交互约定 |
| :--- | :--- | :--- | :--- |
| **动作触发** | `Button` | `@radix-ui/react-slot` | 变体：`default`（唯一主操作）、`outline`（次操作）、`secondary`、`ghost`（表内/图标）、`destructive`、`link`；尺寸：`xs(24)` / `sm(28)` / `md(32)` / `default(36)` / `lg(40)` / `icon` |
| **数据录入** | `Input` / `Textarea` / `PasswordInput` | 原生 + 受控状态 | 统一 `bg-card` 表面、`border-input`、`h-8`（`sm` 筛选）/ `h-9`（默认表单），统一 `aria-invalid` 红框焦点态 |
| **选择切换** | `Select` / `Checkbox` / `RadioGroup` / `Switch` / `DatePicker` | `@radix-ui/react-*` / `react-day-picker` | 下拉浮层统一 `bg-popover` + `shadow-float`；单选项 ≤ 50 条用 `Select`，超过请升级 L3 Picker |
| **信息展示** | `Card` / `Badge` / `StatusBadge` / `Avatar` / `Table` / `Skeleton` / `Separator` | 原生 + CVA | `Card` 统一 `shadow-card`；`Badge` 提供 `default`/`secondary`/`outline`/`destructive`/`success`/`warning`/`info`；`StatusBadge` 统一柔色状态点样式 |
| **导航与分组** | `Tabs` / `Collapsible` / `Command` / `Sidebar` | `@radix-ui/react-*` / `cmdk` | `Tabs` 激活项统一 `bg-card` + `shadow-xs`（分段式）或底线靛蓝强调（工作区页签） |
| **浮层与反馈** | `Dialog` / `AlertDialog` / `Sheet` / `DropdownMenu` / `Popover` / `Tooltip` / `Alert` / `Sonner` | `@radix-ui/react-*` / `sonner` | `Dialog`/`Sheet` 统一 `bg-card` + `shadow-float` + 清晰分区线；轻反馈用 `toast`，阻断型错误用 `Alert`/`QueryState` |

### 3.2 L3 业务模式与领域层（`components/workspace/`, `components/pickers/`, `components/layout/`）

| 归属目录 | 组件 | 解决的业务共性问题 | 必须遵守的模式规范 |
| :--- | :--- | :--- | :--- |
| `workspace/` | `PageHeader` | 页面页头统一 | 左侧标题（20px）+ 副标题/徽章，右侧最多 1 个主 CTA + 1~2 个次操作 |
| `workspace/` | `DataTableShell` | 中后台长列表定高内滚 | 必须配合 `<Main fixed>` 使用；内置粘性表头（`sticky top-0`）、筛选条槽位、批量操作横幅与底部分页 |
| `workspace/` | `RowActions` | 行操作列克制收敛 | 最多直出 **2 个**高频动作（如「查看 / 编辑」），其余与破坏性操作自动收敛进 `···` 更多菜单 |
| `workspace/` | `SplitWorkspace` | 左树右表 / 左右对照 | 左侧定宽独立滚动面板（`14rem~15.5rem`），右侧主工作区弹性铺满 |
| `workspace/` | `DetailDrawer` | 详情查看与轻量编辑 | 固定顶栏 + 独立滚动内容区 + 固定底栏，不破坏背后列表页筛选与滚动位置 |
| `workspace/` | `MetricCard` | 工作台与看板指标卡 | 含标签、状态徽章/图标、`tabular-nums` 主数值与辅助描述 |
| `pickers/` | `OrgTreeSelect` / `UserSelect` / `PermissionSelect` | 万级主数据选择 | 支持树形过滤、服务端分页搜索、`onChange(string \| null)` 统一契约 |
| `components/` | `QueryState` / `ConfirmDialog` / `Can` | 状态反馈、危险确认、权限门禁 | 所有数据查询区块统一用 `QueryState` 承接 Loading/Error/Empty；破坏性动作必过 `ConfirmDialog` |
| `layout/` | `AuthenticatedLayout` / `AppSidebar` / `Header` / `TopBarActions` / `NavUser` | 双域应用外壳 | 业务工作区与平台管理硬切分；顶栏极简；外观/语言设置收敛至左下角 `NavUser` |

---

## 3.3 弹框（Dialog）与抽屉（DetailDrawer）选型黄金规范

为避免同类业务一会弹居中框、一会滑右侧抽屉带来的割裂感，全站严格执行以下**二选一决策树**：

| 交互场景 | 唯一允许组件 | 宽度建议 | 典型例子 |
| :--- | :--- | :--- | :--- |
| **危险 / 破坏性二次确认** | `ConfirmDialog` | `max-w-md (448px)` | 删除组织、停用员工、撤销授权、吊销密钥、熔断放行 |
| **极简短输入弹窗**（≤ 3 个简单字段，无滚动、无复杂选择器） | `Dialog` | `max-w-md (448px)` | 重置密码、调动组织（单字段）、岗位新增/编辑、一次性密钥展示 |
| **中重度表单 / 详情查看 / 多分组与多 Tab 配置 / 需保留背景列表对照** | `DetailDrawer` | `480–580px`（宽表/映射 `640–720px`） | 新增/编辑/查看员工、用户授权列表、新增人员授权、新建/编辑组织、新建/编辑角色、AI 供应商与模型配置、同步配置、任务/审计详情 |

**两条铁律**：
1. 凡是 **字段超过 3 个**，或包含 **人员/组织树选择器、多 Tab、JSON 编辑器、只读详情** 的交互，一律使用 `DetailDrawer`，禁止塞进居中 `Dialog` 出现双层滚动条。
2. 凡是 **用户界面文案**，禁止暴露底层技术框架或中间件名称（如框架名、队列库名、存储引擎名），统一用业务语言表达。

---

## 4. 目录整洁与演进规则

1. **新业务组件归属判定**：
   - 通用无业务语义的基础控件 → `src/components/ui/`（并更新本文档清单）
   - 跨 ≥ 2 个业务模块复用的交互骨架/模式 → `src/components/workspace/`
   - 依赖领域数据接口（组织/人员/权限/模型）的复合控件 → `src/components/pickers/`
   - 仅属于单一业务的页面子组件 → `src/features/<module>/components/`
2. **文件体量红线**：
   - 单个页面或组件文件超过 **400 行** 时，必须按「表格/筛选」「表单抽屉」「弹窗动作」拆分至同模块 `components/` 下。
3. **新增业务模块前置核对**：
   - 是否复用 `PageHeader` + `DataTableShell` / `SplitWorkspace` / `DetailDrawer`？
   - 是否存在裸写 hex 颜色或超过 3 个平铺行操作按钮？
   - 是否同时核验了浅色与深色模式、键盘导航及双语文案？
