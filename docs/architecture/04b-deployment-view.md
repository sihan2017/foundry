# 04b 部署视图（阶段 4b）

> 本视图是技术架构的物理落点。每个节点仅引用已在 `03-application-architecture.md` 登记的 `APP-*`、在 `04a-technology-architecture.md` 登记的 `TECH-*` 以及在 `02-data-architecture.md` 登记的 `DOM-*`。

## 自检结果

- 孤儿项：0（所有 `NODE` 均引用有效 `APP` / `TECH` / `DOM`）
- 冲突项：0（未出现 `04a` 之外的产品）
- 未知项：生产环境的实际副本数、可用区/多机房拓扑、备份保留期与 RTO/RPO 均为「未知」（受 `NFR-06` 约束）

## 节点与分区（NODE）

| ID | 节点名称 | 环境 / 分区 | 承载应用与技术 | 存放数据域 | HA / 容灾要求 |
| --- | --- | --- | --- | --- | --- |
| `NODE-01` | 单机一体化应用节点 | Standalone / 内网应用区 | `APP-01, APP-02, APP-03, APP-04, APP-05, APP-06, APP-07, APP-08, APP-09`；`TECH-01, TECH-03, TECH-05, TECH-06, TECH-07, TECH-08, TECH-09, TECH-10` | 无持久业务库（运行态在内存，前端内嵌） | 未知（取决于 `NFR-06`） |
| `NODE-02` | 主关系数据库节点 | Standalone & Distributed / 内网数据区 | `TECH-02, TECH-03` | `DOM-ORG, DOM-IAM, DOM-AUTHZ, DOM-SYNC, DOM-META, DOM-AGENT, DOM-AUDIT` | 未知（取决于 `NFR-06`） |
| `NODE-03` | 边缘接入网关节点 | Distributed / DMZ 接入区 | `TECH-11` | 无持久化数据域 | 未知（取决于 `NFR-06`） |
| `NODE-04` | 前端静态托管节点 | Distributed / 应用区 | `APP-09`；`TECH-10, TECH-12` | 无持久化数据域 | 未知（取决于 `NFR-06`） |
| `NODE-05` | 分布式后端应用节点 | Distributed / 内网应用区 | `APP-01, APP-02, APP-03, APP-04, APP-05, APP-06, APP-07, APP-08`；`TECH-01, TECH-03, TECH-06, TECH-07, TECH-08, TECH-09` | 无持久业务库（启动自动恢复遗留运行态） | 未知（取决于 `NFR-05, NFR-06`） |
| `NODE-06` | 缓存与消息协作节点 | Distributed / 内网中间件区 | `TECH-04` | 短暂态 KV / 限流 / 取消事件（无权威主数据） | 未知（取决于 `NFR-06`） |

## 物理拓扑图

![阶段 4b 部署物理视图（单机 / 分布式双形态）](diagrams/04b-deployment-view.svg)

> [!IMPORTANT]
> 生产部署中 `NODE-05` 的 `:8888` 端口不应直接暴露给公网，仅允许来自 `NODE-03`（网关）的内网流量；本地开发与 `docker-compose.yml` 仅作联调便利映射。
