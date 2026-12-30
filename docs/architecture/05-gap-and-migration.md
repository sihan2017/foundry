# 05 差距与迁移（阶段 5）

## 自检结果

- 孤儿项：0（所有 `GAP` 均引用现有架构条目 ID）
- 冲突项：0
- 未知项：各差距项的负责人（Owner）与目标上线日期均为「未知」（待团队排期指定）

## 已完成的审查修复基线（2026-12-30）

![阶段 5 审查修复基线与演进迁移路线图](diagrams/05-gap-migration-roadmap.svg)

| 编号 | 原问题 | 已落地修复 | 验证证据 |
| --- | --- | --- | --- |
| P0-1 | 组织写操作未校验数据范围 | 切换为 `ScopeManaged` + `RequireEndpoint` + `OrgAccessService`（迁移 `00017`） | `go test ./...` 通过 |
| P0-2 | 审计走广播事件总线重复/丢失 | 登录/令牌交换/角色更新改为事务内或同步直写审计 | `audit/module_test.go` |
| P0-3 | Agent 工具绕过记录级授权 | 组织增删改走 `OrgAccessService`，绑定查询/授权对齐 `SearchUserBindings` 与 `RequireSuper` | `bootstrap` 测试通过 |
| P1-1 | 权限模拟器依赖旧 `Filter` | 模拟器改为从 `AccessPlan` 投影，删除旧 `Filter`/`subjectFilter` | 全仓零引用 |
| P1-4 | 刷新令牌轮换并发窗口与缺重放检测 | `ConsumeRefreshToken` CAS + 重放吊销整会话 | `iam` 编译与测试通过 |
| P1-5 | SSO state 未绑定浏览器 | `gra_sso_state` HttpOnly Cookie 常量时间比对 + PKCE `S256` | `iam` 单测通过 |
| P1-6 | 网关静态密钥弱比较且不剥离伪造头 | `subtle.ConstantTimeCompare` + release 必填校验 + APISIX `proxy-rewrite` | `authsdk` 测试通过 |
| P1-7 | OP 与 Agent 共用同一加密密钥 | 新增 `agent.secret_key` 配置，并在 release 模式告警 | `config.go` |
| P1-8 | Agent `ConfirmAction` 可重复执行 | 内存锁 + `ClaimPendingAction` CAS | `TestConfirmAction_ConcurrentExecutesOnce` |
| P1-9 | Agent 运行态仅在进程内存且 `s.actions` 泄漏 | 终态清理 `s.actions` + `ClaimSessionRun` CAS + 启动 `RecoverStaleRuns` + EventBus 跨副本取消 | `agent` / `bootstrap` 测试通过 |
| P1-10 | 台账唯一性无索引且 `seq()` 会回绕重复 | 唯一字段生成 `UNIQUE INDEX` + `23505` 映射 `Conflict` + `meta_sequences`（迁移 `00018`） | `meta` 编译与测试通过 |
| P1-11 | OrgSync 熔断漏组织且审批无过期/CAS | 增加 `org_disabled_ratio` 熔断、24h 快照过期、`ClaimPendingRun` CAS 与审批人记录 | `TestComputeDiff_EmptyOrgListTripsCircuitBreaker` |
| P1-12 | `iam`/`orgsync` application 依赖自身 infra | 抽出 `DirectorySource` / `OPStore` / `ConnectorBuilder` 端口并清空 `arch_test` 白名单 | `server/internal/arch_test.go` |
| P1-13 | `Cache`/`Locker` 端口空转 | 删除死文件及配置/compose/`.env.example` 引用 | `git rm` + `go test ./...` |
| 密钥加密 | OP 签名私钥明文 PEM 存库 | 抽出共享 `shared/secretbox` 实现 `enc:v1:` 加密、兼容旧明文及 `RotateSigningKey` | `secretbox_test.go`、`signing_key_test.go` |
| CI 门禁 | CI 缺 PG 且无架构校验 | `.github/workflows/ci.yml` 接入 `postgres:17` + `arch_test.go` + `check-architecture-docs.py` | CI 配置已更新 |

## 待处理差距（GAP）

| ID | 现状与目标差距 | 迁移批次 | 过渡态 | 回退条件 | 负责人 | 引用 |
| --- | --- | --- | --- | --- | --- | --- |
| `GAP-01` | 生产级峰值 QPS、延迟 SLA、RTO/RPO、等保定级尚未书面确认，无法锁定生产节点副本与容灾规格 | 批次 1（立项前） | 暂以开发/联调参数运行 | 无代码回退，需先完成业务与安全会签 | 未知 | `NFR-05, NFR-06, NFR-07, NODE-05` |
| `GAP-02` | 内置智能助手仍以当前登录用户身份调用工具，未启用 `KindAgent` 委托链审计区分 | 批次 2 | 维持现行用户身份调用 | 若 `ADR-06` 选择 B 方案后导致权限回归，回退至用户身份封装 | 未知 | `ADR-06, APP-07, APP-03` |
| `GAP-03` | 网关透传仍基于静态共享密钥，`docker-compose.yml` 暴露后端 `8888` 端口 | 批次 2 | 依赖 APISIX 剥离头与 release 必填门禁 | 若短期 JWT 改造影响下游网关集成，回退至静态密钥 + 内网隔离 | 未知 | `ADR-07, TECH-11, APP-02` |
| `GAP-04` | 前端权限码为手写字面量且 Query Key 缺少统一工厂，存在拼写漂移风险 | 批次 3 | 与后端权限目录人工同步 | 代码生成脚本失败则回退手工常量并保留类型检查 | 未知 | `APP-03, APP-09, PRIN-04` |
| `GAP-05` | `agent/application/service.go`（2000+ 行）等大文件待拆分，`org`/`meta`/`eventbus` 单元测试覆盖偏低 | 批次 3 | 现有 `go test` 与 `arch_test` 护栏运行 | 单测拆分不改外部契约，异常时按文件回滚 | 未知 | `APP-01, APP-06, APP-07` |
| `GAP-06` | 前端 `pnpm knip` 仍余 3 项（`Logo`、`startOIDCLogin`、`@radix-ui/react-scroll-area`），多租户入口暂按单租户运行 | 批次 3 | 维持单租户默认配置 | 若清理影响 UI 组件复用则保留原导出 | 未知 | `APP-02, CON-01` |
