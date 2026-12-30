import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'
import type { AgentToolParamSpec } from './agent-types'

const FALLBACK_FIELD_LABELS: Record<string, string> = {
  user_id: '目标员工',
  username: '登录账号',
  display_name: '员工姓名',
  primary_org_id: '主属组织',
  target_org_id: '目标组织',
  scope_org_id: '授权组织范围',
  parent_id: '上级组织',
  org_id: '所属组织',
  org_type: '组织类型',
  position_id: '标准岗位',
  leader_id: '组织负责人',
  sort_order: '排序号',
  include_children: '包含下级组织',
  code: '编码 / 工号',
  name: '名称',
  title: '职务',
  gender: '性别',
  email: '邮箱',
  phone: '手机号',
  avatar_url: '头像地址',
  password: '初始密码',
  status: '目标状态',
  source: '来源',
  role_code: '角色编码',
  role_codes: '角色列表',
  binding_id: '授权绑定 ID',
  expires_at: '过期时间',
  kind: '凭据类型',
  scopes: '权限作用域',
  allowed_ips: 'IP 白名单',
  config_id: '同步配置',
  model: '业务台账模型',
  data: '业务字段内容',
  id: '目标记录 ID',
  job_id: '后台任务 ID',
  action: '权限动作码',
  resource_type: '资源类型',
  keyword: '搜索关键字',
  depth: '组织层级',
  limit: '返回条数',
  method: '请求方法',
  status_group: '状态码分组',
  state: '任务状态',
  description: '说明',
  packs: '领域工具包',
}

const VALUE_BADGE_LABELS: Record<
  string,
  { label: string; variant: 'success' | 'destructive' | 'secondary' | 'info' }
> = {
  active: { label: '启用 (active)', variant: 'success' },
  disabled: { label: '停用 (disabled)', variant: 'destructive' },
  male: { label: '男', variant: 'secondary' },
  female: { label: '女', variant: 'secondary' },
  unknown: { label: '未知', variant: 'secondary' },
  api_key: { label: 'API 密钥', variant: 'info' },
  service: { label: '服务账号', variant: 'info' },
  group: { label: '集团 (group)', variant: 'secondary' },
  division: { label: '事业群 (division)', variant: 'secondary' },
  company: { label: '子公司 (company)', variant: 'secondary' },
  center: { label: '中心 (center)', variant: 'secondary' },
  department: { label: '部门 (department)', variant: 'secondary' },
  section: { label: '科室 (section)', variant: 'secondary' },
  team: { label: '小组 (team)', variant: 'secondary' },
}

function resolveFieldLabel(
  key: string,
  spec?: AgentToolParamSpec
): { label: string; hint?: string } {
  if (FALLBACK_FIELD_LABELS[key]) {
    return { label: FALLBACK_FIELD_LABELS[key], hint: spec?.description }
  }
  const desc = spec?.description?.trim()
  if (desc) {
    const short = desc.split(/[（(：:，,。]/)[0]?.trim()
    if (short && short.length <= 16) {
      return { label: short, hint: desc }
    }
  }
  return { label: key, hint: desc }
}

function renderParamValue(key: string, value: unknown): React.ReactNode {
  if (value === null || value === undefined || value === '') {
    return <span className='text-muted-foreground'>—</span>
  }
  if (key === 'password') {
    return <span className='font-mono text-muted-foreground'>••••••••</span>
  }
  if (typeof value === 'boolean') {
    return (
      <Badge variant={value ? 'success' : 'secondary'} className='text-[11px]'>
        {value ? '是' : '否'}
      </Badge>
    )
  }
  if (typeof value === 'string') {
    const mapped = VALUE_BADGE_LABELS[value]
    if (mapped) {
      return (
        <Badge variant={mapped.variant} className='text-[11px]'>
          {mapped.label}
        </Badge>
      )
    }
    const isCodeLike =
      /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(value) ||
      /^[A-Za-z0-9._:@/-]{3,}$/.test(value)
    return (
      <span
        className={cn(
          'break-all text-foreground',
          isCodeLike && 'font-mono text-[12px]'
        )}
      >
        {value}
      </span>
    )
  }
  if (typeof value === 'number') {
    return <span className='font-mono tabular-nums'>{value}</span>
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className='text-muted-foreground'>—</span>
    }
    return (
      <div className='flex flex-wrap gap-1'>
        {value.map((item, idx) => (
          <Badge
            key={idx}
            variant='secondary'
            className='max-w-full truncate font-mono text-[11px]'
          >
            {typeof item === 'object' ? JSON.stringify(item) : String(item)}
          </Badge>
        ))}
      </div>
    )
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
    if (entries.length === 0) {
      return <span className='text-muted-foreground'>—</span>
    }
    return (
      <div className='space-y-1 rounded-md border border-border/60 bg-muted/25 p-2'>
        {entries.map(([k, v]) => (
          <div
            key={k}
            className='flex items-start justify-between gap-2 text-[12px]'
          >
            <span className='shrink-0 text-muted-foreground'>{k}</span>
            <span className='min-w-0 text-right font-mono break-all text-foreground'>
              {typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—')}
            </span>
          </div>
        ))}
      </div>
    )
  }
  return <span className='break-all'>{String(value)}</span>
}

interface ToolArgsTableProps {
  args?: Record<string, unknown>
  paramSpecs?: Record<string, AgentToolParamSpec>
  compact?: boolean
  className?: string
}

export function ToolArgsTable({
  args,
  paramSpecs,
  compact = false,
  className,
}: ToolArgsTableProps) {
  const entries = Object.entries(args ?? {}).filter(
    ([, v]) => v !== undefined && v !== null && v !== ''
  )
  if (entries.length === 0) {
    return null
  }

  return (
    <div
      className={cn(
        'overflow-hidden rounded-lg border border-border bg-card',
        className
      )}
    >
      <table className='w-full border-collapse text-left'>
        {!compact && (
          <thead>
            <tr className='border-b border-border/80 bg-muted/40 text-[11px] font-medium text-muted-foreground'>
              <th className='w-[34%] px-3 py-1.5'>参数项</th>
              <th className='px-3 py-1.5'>参数值</th>
            </tr>
          </thead>
        )}
        <tbody className='divide-y divide-border/60'>
          {entries.map(([key, val]) => {
            const spec = paramSpecs?.[key]
            const { label, hint } = resolveFieldLabel(key, spec)
            return (
              <tr
                key={key}
                title={hint || key}
                className={cn(
                  'transition-colors hover:bg-muted/20',
                  compact ? 'text-[12px]' : 'text-[12.5px]'
                )}
              >
                <td
                  className={cn(
                    'align-top font-medium text-muted-foreground',
                    compact ? 'w-[38%] px-2.5 py-1.5' : 'w-[34%] px-3 py-2'
                  )}
                >
                  <span className='inline-flex items-center gap-1'>
                    <span>{label}</span>
                    {spec?.required && (
                      <span className='text-destructive' aria-hidden='true'>
                        *
                      </span>
                    )}
                  </span>
                </td>
                <td
                  className={cn(
                    'min-w-0 align-top text-foreground',
                    compact ? 'px-2.5 py-1.5' : 'px-3 py-2'
                  )}
                >
                  {renderParamValue(key, val)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
