# UML 2.5 建模记法、关系语义与反模式清单

> 整理自 [`roanbrasil/engineer-grade-agent-skills/skills/uml-diagrams`](https://github.com/roanbrasil/engineer-grade-agent-skills/tree/main/skills/uml-diagrams)，并映射为本仓库 `*.uml.json` 的边类型与建模守则。

---

## 1. 类图关系语义对照（严禁混用箭头）

| 关系 | UML 符号 | `*.uml.json` `kind` | 语义含义 | 典型示例 |
| --- | --- | --- | --- | --- |
| **关联 Association** | 实线（可选开放箭头） | `association` / `directed` | 对象持有另一对象引用 | `RoleBinding` → `Role` |
| **聚合 Aggregation** | 空心菱形在整体端 | `aggregation` | 弱拥有：部分可脱离整体独立存在 | `Team` ◇— `Player` |
| **组合 Composition** | 实心菱形在整体端 | `composition` | 强生命周期绑定：整体销毁部分随之销毁 | `RolePolicy` ◆— `DataRule` |
| **泛化 Inheritance** | 实线 + 空心三角指向父类 | `generalization` | `is-a` 继承关系 | `Dog` ──▷ `Animal` |
| **实现 Realization** | 虚线 + 空心三角指向接口 | `realization` | 实现接口 / DIP 端口反转实现 | `PipelineAuthorizer` ┄▷ `Authorizer` |
| **依赖 Dependency** | 虚线 + 开放箭头 | `dependency` | 临时使用（参数、局部变量、包导入） | `application` ┄> `domain` |

**基数标注规范**（`from_label` / `to_label`）：`1`（精确 1）、`0..1`（可选）、`*` / `0..*`（零或多）、`1..*`（至少 1）。

---

## 2. 行为图核心语义

### 时序图（Sequence）
- `sync`（实线实心三角）：阻塞式同步调用；
- `async`（实线开放箭头）：异步投递（不等待返回，如入队 River / 发取消事件）；
- `return`（虚线开放箭头）：调用返回或异常返回；
- 组合片段 `frag`：`alt`（互斥条件分支）、`opt`（可选执行）、`loop`（循环）、`par`（并发）、`break`（异常提前终止）。
- 原则：**关键同步调用必配激活条**（`activate` / `deactivate`），且必覆盖异常/并发冲突路径。

### 状态机图（State Machine）
- 迁移标签标准格式：`触发事件 [守卫条件] / 伴随动作`（如 `ConfirmAction [claimed==true]`、`execErr != nil / 回滚 pending`）。
- 复合状态内部活动：`entry / ...`（进入时执行）、`do / ...`（驻留时执行）、`exit / ...`（离开时执行）。
- 原则：**状态名必须与代码常量逐字一致**；每个非终态都应明确合法迁移与拒绝/超期/失败边，避免“悬空死状态”。

### 活动图（Activity）
- 跨角色或跨模块协作优先启用泳道（`lanes`），明确谁触发、谁计算、谁落库、谁审批。
- 菱形 `decision` 的每条出边必须带方括号守卫条件（如 `[是 · 触发熔断]` / `[否 · 未超阈值]`），分支互斥且完备。
- 并发路径必须成对使用 `fork` 与 `join` 粗黑条。

### 用例图（Use Case）
- 主 Actor（发起方）放系统边界左侧，次 Actor（外部协作系统，如集团 HR、上游 IdP）放右侧。
- `«include»`（`kind: "include"`）：基础用例**必执行**的子用例（箭头从基础指向被包含，如 `配置策略 ┄> 写审计`）。
- `«extend»`（`kind: "extend"`）：条件触发的可选扩展（箭头从**扩展用例指向基础用例**，如 `确认写操作 ┄> 使用 AI 助手`）。

---

## 3. 高频反模式清单（审图必查）

| 反模式 | 危害 | 正确做法 |
| --- | --- | --- |
| 把项目里所有 struct 全塞进一张类图 | 满屏噪音，掩盖核心设计决策 | 只画与当前决策直接相关的聚合根、值对象和端口（建议 ≤ 12 个类） |
| 时序图缺少激活条或只画 Happy Path | 看不清调用寿命、事务边界与并发/权限拒绝处理 | 标清激活条，用 `alt` 画出 403 / 409 CAS / 回滚分支 |
| 状态机图漏掉失败回滚或超期迁移 | 暗示非法迁移不存在，上线后出死锁或脏态 | 核对代码所有状态写入点，显式画回退边并用 `note` 标注并发护栏 |
| 用 UML 类图画系统架构 | 抽象层级错位，读者看不清边界与部署 | 系统边界用 `06a` C4 容器图，上下文协作用 `06c` DDD Context Map |
| 关联不标基数、混用组合与关联 | 无法判断一对一还是一对多及级联删除语义 | 关联两端标基数，严格区分 `composition` / `aggregation` / `directed` |
| 只提交导出的图片或手工改 SVG | 代码演进后图立刻腐烂，diff 不可审 | 永远修改 `*.uml.json` 后跑 `make gen-uml-svgs && make check-uml-svgs` |
