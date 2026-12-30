# 04a 技术架构（阶段 4a）

> 列出实际落地的技术服务、标准、架构决策（`ADR`）与假设（`ASM`）。每项决策最多比较两个选项；待决项由人类拍板。

## 自检结果

- 孤儿项：0（所有 `TECH` 均引用 `APP` 或 `NFR`，所有 `ADR`/`ASM` 均引用受影响 ID）
- 冲突项：0
- 未知项：受 `NFR-05`/`NFR-06`/`NFR-07` 为「未知」影响，暂不对集群规模与容灾级别做选型锁定

## 技术服务与标准（TECH）

![阶段 4a 技术架构栈与决策/假设面板](diagrams/04a-technology-architecture.svg)

| ID | 技术组件 / 标准 | 用途 | 依据（APP / NFR） |
| --- | --- | --- | --- |
| `TECH-01` | Go 1.27 + Gin HTTP 运行时 | 承载全部后端应用组件与 REST API | `APP-01, APP-02, APP-03, APP-04, APP-05, APP-06, APP-07, APP-08` |
| `TECH-02` | PostgreSQL 17（GORM + pgx/v5 + goose） | 主关系与 JSONB 存储、唯一索引、`meta_sequences` 单调序列与迁移管理 | `NFR-01, NFR-02, APP-01, APP-02, APP-03, APP-04, APP-05, APP-06, APP-07, APP-08` |
| `TECH-03` | River（基于 PostgreSQL） | 持久化后台任务队列（同步调度、吊销外发重试） | `APP-04, APP-05, NFR-02` |
| `TECH-04` | Redis | 分布式模式下的 KVStore、限流与跨副本取消事件广播（`agent.run.cancel`） | `APP-02, APP-07, NFR-03` |
| `TECH-05` | 进程内内存驱动 + PG KVStore | 单机模式下的限流、内存事件总线与数据库 KV 存储 | `APP-02, APP-07, NFR-03` |
| `TECH-06` | `zitadel/oidc/v3` + `coreos/go-oidc/v3` + `pkg/authsdk` | 内嵌 OIDC OP、企业 SSO RP（含 `gra_sso_state` Cookie 与 PKCE S256）及可复用验签 SDK | `APP-02, APP-04, NFR-04` |
| `TECH-07` | 共享 `secretbox`（AES-256-GCM） | 域隔离加密 LLM API Key 与 OP RSA-2048 签名私钥 | `APP-02, APP-07, NFR-04` |
| `TECH-08` | Go AST 白名单沙箱解释器 | 安全执行动态台账默认值与跨字段校验规则（正则基于 RE2，无 ReDoS） | `APP-06, PRIN-03` |
| `TECH-09` | CloudWeGo Eino | 智能助手多模型调用、工具编排与降级路由 | `APP-07` |
| `TECH-10` | React 19 + TypeScript + Vite + TanStack Router/Query + Tailwind 4 + shadcn/ui | 管理端前端构建、路由、数据查询与 Enterprise Crisp 设计体系 | `APP-09` |
| `TECH-11` | Apache APISIX | 分布式边缘网关，声明式限流并通过 `proxy-rewrite` 剥离客户端伪造身份头 | `APP-02, NFR-03` |
| `TECH-12` | Nginx + 运行时 `/config.js` | 分离部署模式下的前端静态资源托管与运行时配置注入 | `APP-09, GOAL-06` |

## 架构决策记录（ADR）

| ID | 状态 | 决策主题 | 备选方案（≤2）与取舍理由 | 受影响 ID |
| --- | --- | --- | --- | --- |
| `ADR-01` | 已采纳 | 授权引擎选型 | 选项 A：自研可读管线 + `AccessPlan`（与业务 SQL 和字段权限同源，支持解释跟踪）；选项 B：Casbin（难以表达组织树上限交集与记录级字段投影）。选 A | `APP-03, PRIN-02` |
| `ADR-02` | 已采纳 | 应用拓扑形态 | 选项 A：模块化单体 + 双部署驱动（事务边界清晰、单机交付简单）；选项 B：初期拆微服务（运维与一致性成本远超当前已知规模）。选 A | `APP-01, APP-02, APP-03, GOAL-06` |
| `ADR-03` | 已采纳 | 审计写入机制 | 选项 A：事务内/同步直接写审计（零重复、零静默丢弃）；选项 B：广播事件总线异步订阅（多副本重复写入且崩溃丢失）。选 A | `APP-08, PRIN-05, KPI-03` |
| `ADR-04` | 已采纳 | 浏览器令牌传递方式 | 选项 A：HttpOnly Cookie + `gra_sso_state` Cookie（防 XSS 读取与 login CSRF）；选项 B：URL Fragment / localStorage（暴露给前端脚本）。选 A | `APP-02, CON-04` |
| `ADR-05` | 已采纳 | 闲置基础设施端口处置 | 选项 A：删除无业务消费的 `Cache`/`Locker` 端口与配置（降低心智负担与配置漂移）；选项 B：继续保留空实现。选 A | `PRIN-07, TECH-04, TECH-05` |
| `ADR-06` | 待决 | 内置智能助手委托主体 | 选项 A：维持以当前登录用户 Principal 调用受控用例；选项 B：包装为独立 `KindAgent` 委托主体并调整 `SearchUserBindings` 与预置绑定。待人拍板 | `APP-07, APP-03, ROLE-05` |
| `ADR-07` | 待决 | 网关身份透传机制 | 选项 A：保留常量时间校验静态共享密钥 + APISIX 剥离头；选项 B：升级为网关签发短期 JWT（彻底消除静态密钥泄露面）。待人拍板 | `TECH-11, APP-02, CON-02` |

## 假设记录（ASM）

| ID | 假设内容 | 风险与失效条件 | 受影响 ID |
| --- | --- | --- | --- |
| `ASM-01` | 当前阶段按单租户部署运行，各业务表仅预留租户隔离字段，不启用多租户路由 | 若上线多租户 SaaS，需补充租户解析中间件与全链路测试 | `CON-01, APP-02` |
| `ASM-02` | 单机模式下进程内内存限流与事件总线足以支撑内部管理后台场景 | 若转为多副本部署，必须切换 `distributed` 模式启用 `TECH-04` | `TECH-05, APP-07` |
| `ASM-03` | 上游目录同步接口支持稳定外部唯一标识与全量快照返回 | 若上游仅支持增量且无停用标记，需重新定义 `RULE-03` 熔断口径 | `APP-05, RULE-03` |
