# 06 软件设计层（C4 / DDD / 整洁架构）

> 本层对应「阶段 3 应用架构确认之后」的代码组织规范，回答“代码怎么写与怎么守住依赖方向”，不替代阶段 0–5 的系统架构条目。

## 1. C4 系统容器与外部边界

![06a 软件设计层：C4 系统容器与边界视图](diagrams/06a-c4-container.svg)

## 2. DDD 战术设计：六边形与整洁架构

![06b 软件设计层：DDD 战术分层与六边形/整洁架构](diagrams/06b-ddd-hexagonal-clean.svg)

## 3. DDD 战略设计：限界上下文映射图

![06c 软件设计层：DDD 战略限界上下文映射图](diagrams/06c-ddd-context-map.svg)

## 4. 模块化单体与限界上下文（1:1 映射 `APP-*`）

后端位于 `server/internal/modules/`，每个模块对应一个限界上下文：

| 模块目录 | 对应应用组件 | 主要职责 |
| --- | --- | --- |
| `modules/org` | `APP-01` | 组织树、岗位、人员生命周期、`OrgAccessService` / `PersonnelService` |
| `modules/iam` | `APP-02` | OIDC OP、企业 SSO RP（Cookie state + PKCE）、密钥加密与轮换、刷新令牌 CAS 与重放吊销 |
| `modules/authz` | `APP-03` | `Registry`、角色策略、菜单、`AccessPlan`、记录与字段级权限判定 |
| `modules/dsh` | `APP-04` | 应用准入判定、资源授权与持久化吊销外发箱 |
| `modules/orgsync` | `APP-05` | `DirectorySource` 适配器、差异计算、组织/人员双熔断审批与任务调度 |
| `modules/meta` | `APP-06` | 动态模型、AST 白名单沙箱、`meta_sequences` 单调序列与唯一索引固化 |
| `modules/agent` | `APP-07` | 模型供应、工具策略、多轮会话、崩溃恢复、跨副本取消与原子认领执行 |
| `modules/audit` | `APP-08` | 事务内同步接收并查询安全操作审计日志 |

## 5. 整洁架构依赖方向与机器护栏

```
interfaces/http  --->  application  --->  domain  <---  infrastructure
```

- **domain**：纯实体、值对象、领域服务、仓储/适配器端口；禁止引入 `gin`、`gorm`、`pgx`、`eino`。
- **application**：用例编排、事务（`uow.UnitOfWork`）与端口调用；禁止引入本模块的 `infrastructure`。
- **infrastructure**：GORM/pgx 仓储实现、外部 HTTP/OIDC/Eino 适配器、`secretbox` 加密持久化。
- **interfaces/http**：Gin 路由、DTO 绑定、权限中间件（`RequirePerm` / `RequireEndpoint` / `RequireSuper`）与统一响应。
- **机器护栏**：`server/internal/arch_test.go` 在 `go test ./...` 与 CI 中自动验证上述分层边界（零豁免白名单）。

## 6. 共享内核与对外 SDK

- `server/internal/shared/uow`：上下文事务单元与 `AfterCommit` 回调。
- `server/internal/shared/principal`：统一主体抽象（`user | service | agent | api_key | scoped_token`）与委托链。
- `server/internal/shared/apperr` / `response`：统一错误语义与 HTTP 响应信封。
- `server/internal/shared/secretbox`：域隔离 AES-256-GCM 认证加密原语。
- `server/internal/shared/events`：用于允许丢失通知的轻量事件契约（不承载合规审计）。
- `server/pkg/authsdk`：供外部用户端服务复用的 JWT / Cookie 验签与 `Principal` 解析 SDK。
- `server/pkg/host`：供下游单二进制宿主项目（如 Monorepo 根仓）零侵入装配扩展迁移、权限目录、路由、River 后台任务、Agent 工具包与合并后前端静态资源的公开宿主扩展接缝（零 `internal/` 类型暴露）；配套前端扩展入口位于 `web/admin/src/host/index.ts`。

## 7. 专项细则索引

- [认证与授权设计](../02-auth-and-authz.md)
- [集团组织同步协议](../03-orgsync-protocol.md)
- [动态模型设计](../04-dynamic-model-design.md)
- [企业权限中心落地方案](../05-enterprise-authz-rollout.md)
- [AI 受控工具清单（自动生成）](../AGENT_TOOLS.md)
- [组件库标准规范](../COMPONENT_SPEC.md)
- [视觉设计系统](../../DESIGN.md)
