# Foundry 详细设计多图组合指南（全 SVG 工作流）

> 本文件定义**详细设计阶段**如何用多张 1440px SVG 图组合成一套完整、无冗余、受 CI 漂移校验保护的设计视图，以及与 `docs/architecture/`（TOGAF 4A + C4 + DDD）的职责边界。

---

## 1. 三层设计图职责边界（全部统一输出 1440px SVG）

| 层次 | 载体与生成器 | 回答什么问题 |
| --- | --- | --- |
| **系统级 4A 蓝图**（阶段 0–5） | `docs/architecture/00..05*.md` → `make gen-arch-svgs` → `diagrams/*.svg` | 范围、业务能力、概念实体唯一主责、应用集成、技术流与部署分区 |
| **软件设计宏观层**（C4 / DDD） | `docs/architecture/06-software-design.md` → `06a` / `06b` / `06c` SVG | 容器边界、六边形分层与 DIP、限界上下文映射 |
| **详细设计多图组合**（本指南） | `docs/**/diagrams/*.uml.json` → `make gen-uml-svgs` → `*.svg` | 单条链路怎么跑、对象怎么变状态、跨角色怎么审批、领域类/物理表怎么落 |

---

## 2. 详细设计「多图组合」标准套餐

按设计复杂度选一套 2–4 张图的组合，不要把 9 种图全画一遍：

| 设计场景 | 推荐 SVG 组合（2–4 张） | 必须标注的关键要素 | 参考样例（`../examples/`） |
| --- | --- | --- | --- |
| **A. 常规接口 / CRUD 特性** | 1. `sequence`（主路径 + 鉴权拒绝）<br>2. `er` 或 `class`（仅改动实体） | `endpoint_key`、`RequirePerm` / `RequireEndpoint`、`uow.WithinTx`、错误码 | `01-sequence` + `05-er` |
| **B. 跨角色审批 / 治理流程**（如权限策略变更、OrgSync 审批） | 1. `usecase`（Actor × 边界）<br>2. `activity`（多角色泳道）<br>3. `state`（运行态/审批态迁移）<br>4. `sequence`（核心提交与并发锁） | `WithAuthorizationLock`、熔断阈值、24h 超期/拒绝回退边、`AuditRecorder` | `06-usecase` + `03-activity` + `02-state` |
| **C. 安全认证 / 令牌 / 并发协议**（如 SSO PKCE、刷新重放、Agent CAS） | 1. `sequence`（含 `alt` 重放/并发竞争）<br>2. `state`（令牌或动作生命周期） | CAS SQL 条件、`HttpOnly Cookie`、常量时间比较、吊销 Outbox | `01-sequence` + `02-state` |
| **D. 复杂领域模型 / 动态引擎**（如 `meta` 固化、`authz` 引擎） | 1. `class`（聚合根、值对象、Output Port）<br>2. `er`（物理表、唯一索引、序列）<br>3. `component` 或 `package`（端口装配与依赖方向）<br>4. `sequence`（关键执行时序） | 聚合边界、接口端口名、零框架依赖、`23505 -> Conflict` 映射 | `04-class` + `05-er` + `07-component` + `09-package` |

---

## 3. 跨图一致性 4 条硬规则

1. **挂接 4A ID**：每份 `*.uml.json` 的 `refs` 字段必须列出对应的 `APP-*` / `CAP-*` / `ENT-*` / `INT-*` / `NODE-*` ID，避免脱离系统架构的孤立详设。
2. **状态枚举跨图同名**：`state` 图里的状态名（如 `pending` / `executing` / `approved` / `rejected`）必须与 `sequence` 的 `alt` 条件、`activity` 的节点文案和 Go 源码常量逐字一致。
3. **必画失败与并发分支**：详设图至少覆盖权限拒绝（403）、CAS 并发冲突（409）、熔断拦截或事务回滚路径。
4. **CI 零漂移 + Playwright 目检**：
   - 提交前运行 `make gen-uml-svgs && make check-uml-svgs`，保证 `*.uml.json` 与 `*.svg` 零漂移；
   - 新增或改动版式后，必须用 Playwright Chromium 按原尺寸渲染 PNG 肉眼核查，确保零重叠、零穿线、零截断。
