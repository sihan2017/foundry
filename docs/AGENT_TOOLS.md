# Foundry AI 受控工具清单（确定性生成）

> 本文件由 `make gen-agent-tools`（`server/cmd/toolgen`）从强类型工具契约自动生成，严禁手工漂移维护。

- 工具总数：**35**
- 工具分块数：**6**（运行时采用按需渐进加载 + LRU 卸载，单轮最多挂载 2 个领域包）

## 领域包：`org`（13 个工具）

| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `change_user_status` | 启用或停用员工账号 | 操作（默认确认） | `org:user:change_status` | `status` (active/disabled), `user_id` | — | 修改指定员工账号的启用（active）或停用（disabled）状态。 |
| `create_organization` | 新增组织架构节点 | 操作（默认确认） | `org:org:write` | `code`, `name` | `description`, `leader_id`, `org_type` (group/division/company/center/department/section/team), `parent_id`, `sort_order` | 在组织架构树中创建一个新的组织/部门节点。 |
| `create_position` | 新增标准岗位 | 操作（默认确认） | `org:org:write` | `code`, `name` | `description` | 创建一个新的标准岗位定义。 |
| `create_user` | 新增员工账号 | 操作（默认确认） | `org:user:create` | `display_name`, `primary_org_id`, `username` | `avatar_url`, `code`, `email`, `gender` (male/female/unknown), `password`, `phone`, `position_id`, `title` | 在指定授权组织下创建一名新员工账号，必须提供登录账号、员工姓名与主属组织（支持组织 ID、编码或名称）。 |
| `delete_organization` | 删除组织节点 | 操作（默认确认） | `org:org:write` | `id` | — | 删除指定的空组织节点（若存在下级组织或成员将拒绝删除）。 |
| `get_org_overview` | 查询集团组织与人员概览 | 查询放行 | `platform:overview:read` | — | — | 获取当前租户下的组织总数、层级深度、各层级组织数量、员工总数与启用数、岗位数、角色数与来源分布。 |
| `get_user_detail` | 查看员工完整档案 | 查询放行 | `org:user:read` | `user_id` | — | 按员工 ID、账号、工号或姓名查询其详细信息、所属组织与已授予角色列表（严格遵循行级数据权限）。 |
| `list_positions` | 查询标准岗位列表 | 查询放行 | `org:org:read` | — | `keyword` | 列出当前租户下的所有标准岗位及其编码与说明。 |
| `search_organizations` | 检索组织架构节点 | 查询放行 | `org:org:read` | — | `depth`, `keyword`, `limit` | 按关键字或层级深度（0~5）检索集团组织架构，返回组织 ID、编码、名称、层级、类型与状态。 |
| `search_users` | 查询授权范围内的员工 | 查询放行 | `org:user:read` | — | `gender` (male/female/unknown), `include_children`, `keyword`, `limit`, `org_id`, `role_code`, `source`, `status` (active/disabled) | 按姓名、工号、账号关键字或启用/停用状态查询当前用户有权查看的员工列表（自动遵守行级数据范围）。 |
| `transfer_user` | 调动员工所属组织 | 操作（默认确认） | `org:user:transfer` | `target_org_id`, `user_id` | — | 将指定员工的主属组织调动到目标组织节点。 |
| `update_organization` | 修改组织节点信息 | 操作（默认确认） | `org:org:write` | `id` | `description`, `leader_id`, `name`, `org_type` (group/division/company/center/department/section/team), `parent_id`, `sort_order`, `status` (active/disabled) | 修改指定组织的名称、类型、说明或启用/停用状态。 |
| `update_user` | 修改员工资料 | 操作（默认确认） | `org:user:update` | `user_id` | `avatar_url`, `code`, `display_name`, `email`, `gender` (male/female/unknown), `phone`, `title` | 修改指定员工的姓名、职务、邮箱或手机号。 |

## 领域包：`authz`（5 个工具）

| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `grant_role_binding` | 为员工授予角色 | 操作（默认确认） | `authz:binding:grant` | `role_code`, `user_id` | `expires_at`, `include_children`, `scope_org_id` | 将指定角色授予目标员工，可选限定组织范围。 |
| `list_roles` | 查询系统角色列表 | 查询放行 | `authz:role:read` | — | — | 列出当前租户下的所有权限角色、编码、说明及权限点数量。 |
| `list_user_roles` | 查询员工已授予的角色 | 查询放行 | `authz:binding:read` | `user_id` | — | 查询指定员工当前拥有的全部角色授权记录及其绑定 ID 与数据范围。 |
| `revoke_role_binding` | 撤销员工角色授权 | 操作（默认确认） | `authz:binding:revoke` | `binding_id` | — | 根据角色绑定 ID 撤销对应的角色授权。 |
| `simulate_permission` | 实时权限判定测算 | 查询放行 | `authz:simulate` | `action` | `resource_type` | 测算当前登录用户对指定动作码与资源类型是否具备访问权限及判定原因。 |

## 领域包：`iam`（5 个工具）

| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `create_api_key` | 签发 API 访问密钥 | 操作（默认确认） | `iam:apikey:write` | `name` | `allowed_ips`, `expires_at`, `kind` (api_key/service), `role_codes`, `scopes` | 为自动化集成或外部服务签发一个新的 API 访问密钥。 |
| `list_api_keys` | 查询 API 访问密钥 | 查询放行 | `iam:apikey:read` | — | — | 列出当前租户下已签发的 API Key / 服务账号凭据（不返回明文密钥）。 |
| `list_oauth_clients` | 查询 OAuth 接入应用 | 查询放行 | `iam:sso:read` | — | — | 列出当前租户下注册的 OAuth 应用客户端 ID、名称与授权模式。 |
| `list_sso_connectors` | 查询企业登录连接器 | 查询放行 | `iam:sso:read` | — | — | 列出当前租户已配置的企业单点登录（SSO）连接器及其启用状态。 |
| `revoke_api_key` | 撤销 API 访问密钥 | 操作（默认确认） | `iam:apikey:write` | `id` | — | 立即吊销指定的 API 访问密钥，使其无法继续调用接口。 |

## 领域包：`orgsync`（3 个工具）

| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `list_orgsync_configs` | 查询组织同步配置 | 查询放行 | `orgsync:read` | — | — | 列出当前租户已配置的外部组织主数据同步源及其调度状态。 |
| `list_orgsync_runs` | 查询组织同步执行记录 | 查询放行 | `orgsync:read` | — | `config_id`, `limit` | 查看近期组织同步任务的执行状态、新增/更新/停用人数统计。 |
| `trigger_orgsync` | 触发组织主数据同步 | 操作（默认确认） | `orgsync:run` | `config_id` | — | 将指定组织同步配置提交至后台队列执行。 |

## 领域包：`meta`（5 个工具）

| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `create_dyn_record` | 新增业务台账记录 | 操作（默认确认） | `按模型/记录动态鉴权` | `data`, `model` | `org_id` | 在指定的已发布业务台账模型中新增一条业务记录。 |
| `delete_dyn_record` | 删除业务台账记录 | 操作（默认确认） | `按模型/记录动态鉴权` | `id`, `model` | — | 删除指定业务台账中的一条记录。 |
| `list_dyn_models` | 查看已授权的业务台账模型 | 查询放行 | `按模型/记录动态鉴权` | — | — | 列出当前用户有权访问的已发布动态业务模型及其字段定义。 |
| `query_dyn_records` | 查询业务台账记录 | 查询放行 | `按模型/记录动态鉴权` | `model` | `keyword`, `limit` | 按模型标识与关键字检索当前用户有权查看的业务台账记录。 |
| `update_dyn_record` | 修改业务台账记录 | 操作（默认确认） | `按模型/记录动态鉴权` | `data`, `id`, `model` | `org_id` | 更新指定业务台账中的已有记录字段。 |

## 领域包：`system`（4 个工具）

| 工具标识 | 中文名称 | 类型 | 权限点 | 必填参数 | 可选参数 | 说明 |
| --- | --- | --- | --- | --- | --- | --- |
| `cancel_job` | 取消后台任务 | 操作（默认确认） | `orgsync:run` | `job_id` | — | 取消正在排队或运行中的后台异步任务。 |
| `list_jobs` | 查询后台任务队列 | 查询放行 | `audit:read` | — | `limit`, `state` (available/running/completed/retryable/discarded/cancelled) | 查询后台异步任务的执行状态（运行中、已完成、失败、等待重试等）。 |
| `query_audit_logs` | 查询系统审计日志 | 查询放行 | `audit:read` | — | `keyword`, `limit`, `method` (GET/POST/PUT/PATCH/DELETE), `status_group` (2xx/4xx/5xx) | 按关键字、HTTP 方法或状态码分组检索近期系统操作审计日志。 |
| `retry_job` | 重试后台任务 | 操作（默认确认） | `orgsync:run` | `job_id` | — | 重新调度执行一个失败或已取消的后台异步任务。 |

