# Foundry 企业基座 · 4A 架构仓库

> 本目录按照「标准系统建设前期架构设计指导方案（2026-12-30）」组织：**业务（Business）→ 数据（Data）→ 应用（Application）→ 技术（Technology，含部署物理视图）→ 差距与迁移**。
> 所有条目均带唯一 ID，可跨文档互相引用，并由 `make check-arch-docs`（[`scripts/check-architecture-docs.py`](../../scripts/check-architecture-docs.py)）自动校验。

## 依赖链与目录索引

![Foundry 4A 企业架构全景与依赖链](diagrams/00-4a-overview.svg)

| 阶段 | 文件 | 对象前缀 | 说明 |
| --- | --- | --- | --- |
| 0 范围与约束 | [00-scope-and-constraints.md](00-scope-and-constraints.md) | `GOAL` `PRIN` `CON` `FACT` `NFR` | 边界、不做清单、原则（≤7）、现状事实、质量属性与未知项 |
| 1 业务架构 | [01-business-architecture.md](01-business-architecture.md) | `CAP` `VS` `ROLE` `BO` `RULE` `KPI` | 纯业务语言，禁止出现库表、中间件、协议与框架名词 |
| 2 数据架构 | [02-data-architecture.md](02-data-architecture.md) | `ENT`（含 `DOM-*` 数据域） | 概念实体与唯一权威来源，禁止出现物理表名与字段类型 |
| 3 应用架构 | [03-application-architecture.md](03-application-architecture.md) | `APP` `INT` | 按能力切分组件，每个 `ENT` 有且只有一个主责 `APP` |
| 4a 技术架构 | [04a-technology-architecture.md](04a-technology-architecture.md) | `TECH` `ADR` `ASM` | 技术服务、标准、待决/已采纳决策及明确假设 |
| 4b 部署视图 | [04b-deployment-view.md](04b-deployment-view.md) | `NODE` | 单机与分布式物理视图、网络分区、容灾边界 |
| 5 差距与迁移 | [05-gap-and-migration.md](05-gap-and-migration.md) | `GAP` | 已完成审查修复基线与后续演进差距、批次及回退条件 |
| 软件设计层 | [06-software-design.md](06-software-design.md) | C4 / DDD | 阶段 3 确认后的代码组织、限界上下文与依赖护栏 |

## 元模型引用规则

| 对象 | 必须引用 |
| --- | --- |
| `CAP` | `GOAL` |
| `VS` / `ROLE` / `BO` | `CAP` |
| `RULE` / `KPI` | `BO` 或 `VS` |
| `ENT` | `BO` |
| `APP` | `CAP`，且主责唯一 `ENT` 集合（消费层可标注 `无`） |
| `INT` | 两端 `APP`、传递的 `ENT` |
| `TECH` | `APP` 或 `NFR` |
| `NODE` | 承载的 `APP` 或 `TECH`（以及存放的数据域 `DOM-*`） |
| `ADR` / `ASM` / `GAP` | 受影响的条目 ID |

## 评审检查单（出现任一项即退回）

- [x] 不存在孤儿条目，也不引用不存在的 ID（由脚本自动校验）
- [x] 不存在同一概念实体拥有两个主责应用（由脚本自动校验）
- [x] 每条集成关系均有对应的数据流实体（由脚本自动校验）
- [x] 部署节点上不出现技术架构未登记的产品（由脚本自动校验）
- [x] 原则总数不超过 7 条且方案不违背已定原则（由脚本自动校验数量）
- [x] 现状（`FACT`）、假设（`ASM`）、决策（`ADR`）、缺项（`未知`）分开记录
- [x] 未在缺乏质量属性依据的情况下虚构生产机房数、副本数、峰值 QPS 或 RTO/RPO

## 治理与自动校验

```bash
make gen-arch-svgs && make check-arch-docs
```

- 架构条目集中在本目录随代码仓库版本化管理，CI 自动运行校验脚本。
- 所有 SVG 蓝图的版式、色板、横切栏、边框语义与图例遵循 [架构设计图规范](../DIAGRAM_SPEC.md)，禁止手工编辑生成后的 SVG。
- 新增需求或模块必须先挂接已有 `CAP-*` 与 `APP-*`；无法挂接时须先说明是新能力还是重复建设。
- 专项实施细则继续维护在仓库上层文档：[认证与授权](../02-auth-and-authz.md)、[OrgSync 协议](../03-orgsync-protocol.md)、[动态模型设计](../04-dynamic-model-design.md)、[企业权限中心落地方案](../05-enterprise-authz-rollout.md)、[AI 工具清单](../AGENT_TOOLS.md)、[组件规范](../COMPONENT_SPEC.md)。
