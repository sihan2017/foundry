import { lazy, Suspense, useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  Activity,
  ArrowUpRight,
  Briefcase,
  Building2,
  KeyRound,
  LayoutGrid,
  Send,
  Server,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { useAuthStore } from '@/stores/auth-store'
import { apiGet } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { useAgentCopilot } from '@/context/agent-provider'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { getDomainForUrl } from '@/components/layout/data/sidebar-data'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { type NavLink } from '@/components/layout/types'
import { useDomainNavigation } from '@/components/layout/use-authorized-nav-groups'
import { QueryState } from '@/components/query-state'
import { TopBarActions } from '@/components/top-bar-actions'
import { MetricCard } from '@/components/workspace/metric-card'
import { PageHeader } from '@/components/workspace/page-header'
import { AgentCopilotPanel } from '@/features/agent/agent-copilot'

const OrgDepthChart = lazy(() =>
  import('./org-depth-chart').then((m) => ({ default: m.OrgDepthChart }))
)
const UserSourceChart = lazy(() =>
  import('./user-source-chart').then((m) => ({ default: m.UserSourceChart }))
)

interface SystemInfo {
  mode: string
  issuer: string
  drivers: Record<string, string | boolean>
}

interface OverviewStats {
  orgs_total: number
  org_levels: number
  positions_total: number
  roles_total: number
  audit_total: number
  orgs_by_depth: Array<{ key: string; count: number }>
}

interface PersonnelStats {
  users_total: number
  users_active: number
  users_by_gender: Array<{ key: string; count: number }>
  users_by_source: Array<{ key: string; count: number }>
  users_by_status: Array<{ key: string; count: number }>
  users_by_organization: Array<{ key: string; count: number }>
}

function ChartSkeleton({ height }: { height: number }) {
  return <Skeleton className='w-full' style={{ height }} />
}

export function Dashboard() {
  const canAdmin = useAuthStore(
    (s) =>
      s.auth.hasPermission('api:platform.overview.stats') &&
      (s.auth.hasPermission('ui:dashboard:overview') ||
        s.auth.hasPermission('ui:dashboard:org_depth'))
  )
  return canAdmin ? <AdminDashboard /> : <PersonalDashboard />
}

type WorkspaceMode = 'direct' | 'agent'

function WorkspaceModeToggle({
  mode,
  onChange,
}: {
  mode: WorkspaceMode
  onChange: (next: WorkspaceMode) => void
}) {
  const { t } = useI18n()
  return (
    <div
      role='tablist'
      aria-label={t('dashboard.workspaceTitle')}
      className='inline-flex items-center rounded-lg border border-border bg-muted/60 p-0.5'
    >
      <button
        type='button'
        role='tab'
        aria-selected={mode === 'direct'}
        onClick={() => onChange('direct')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
          mode === 'direct'
            ? 'bg-card text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'
        )}
      >
        <LayoutGrid className='size-3.5' aria-hidden='true' />
        {t('agent.modeDirect')}
      </button>
      <button
        type='button'
        role='tab'
        aria-selected={mode === 'agent'}
        onClick={() => onChange('agent')}
        className={cn(
          'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
          mode === 'agent'
            ? 'bg-primary text-primary-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground'
        )}
      >
        <Sparkles className='size-3.5' aria-hidden='true' />
        {t('agent.modeAgent')}
      </button>
    </div>
  )
}

function OmniIntentBar({
  onSwitchToAgent,
}: {
  onSwitchToAgent?: () => void
}) {
  const { t } = useI18n()
  const { askAgent, askAgentInPage } = useAgentCopilot()
  const [intent, setIntent] = useState('')

  const quickIntents = [
    t('agent.quickPrompt1'),
    t('agent.quickPrompt2'),
    t('agent.quickPrompt3'),
    t('agent.quickPrompt4'),
  ]

  const submitIntent = (raw: string) => {
    const text = raw.trim()
    if (!text) {
      if (onSwitchToAgent) {
        onSwitchToAgent()
      } else {
        askAgent()
      }
      return
    }
    setIntent('')
    if (onSwitchToAgent) {
      askAgentInPage(text)
      onSwitchToAgent()
    } else {
      askAgent(text, { newSession: true })
    }
  }

  return (
    <Card className='gap-3 border-border/90 bg-card px-4 py-3.5 shadow-card'>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submitIntent(intent)
        }}
        className='flex items-center gap-2'
      >
        <div className='flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary'>
          <Sparkles className='size-4' aria-hidden='true' />
        </div>
        <Input
          value={intent}
          onChange={(e) => setIntent(e.target.value)}
          aria-label={t('agent.intentPlaceholder')}
          placeholder={t('agent.intentPlaceholder')}
          className='h-9 flex-1 border-border/80 bg-card text-sm focus-visible:border-primary'
        />
        <Button type='submit' size='sm' className='h-9 shrink-0 gap-1.5 px-3.5'>
          <Send className='size-3.5' aria-hidden='true' />
          <span>{t('agent.send')}</span>
        </Button>
      </form>
      <div className='flex flex-wrap items-center gap-1.5'>
        {quickIntents.map((prompt) => (
          <button
            key={prompt}
            type='button'
            onClick={() => submitIntent(prompt)}
            className='rounded-full border border-border bg-muted/45 px-2.5 py-1 text-[11px] text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/5 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
          >
            {prompt}
          </button>
        ))}
      </div>
    </Card>
  )
}

function AICopilotWorkspace(_props: { stats?: OverviewStats }) {
  return (
    <div className='h-[calc(100svh-184px)] min-h-[540px] overflow-hidden rounded-xl border border-border bg-card shadow-card'>
      <AgentCopilotPanel embedded />
    </div>
  )
}

function AuthorizedModulesGrid({ compact = false }: { compact?: boolean }) {
  const { t } = useI18n()
  const { allGroups } = useDomainNavigation()

  const entries = useMemo(() => {
    const out: Array<NavLink & { groupTitle: string; domain: string }> = []
    for (const group of allGroups) {
      for (const item of group.items) {
        if (item.url && item.url !== '/') {
          out.push({
            ...item,
            groupTitle: group.title,
            domain: getDomainForUrl(String(item.url)),
          })
        }
        if (item.items) {
          for (const sub of item.items) {
            if (sub.url && sub.url !== '/') {
              out.push({
                ...sub,
                groupTitle: group.title || item.title,
                domain: getDomainForUrl(String(sub.url)),
              })
            }
          }
        }
      }
    }
    return out.slice(0, 6)
  }, [allGroups])

  if (!entries.length) return null

  return (
    <section className='space-y-2.5'>
      <div className='flex flex-wrap items-baseline justify-between gap-2'>
        <h2 className='text-sm font-semibold tracking-tight text-foreground'>
          {t('dashboard.quickEntriesTitle')}
        </h2>
        <span className='text-xs text-muted-foreground'>
          {t('dashboard.quickEntriesHint')}
        </span>
      </div>
      <div
        className={
          compact
            ? 'grid gap-2.5'
            : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-3'
        }
      >
        {entries.map((entry) => {
          const Icon = entry.icon ?? LayoutGrid
          const isWorkspace = entry.domain === 'workspace'
          const inner = (
            <Card className='card-interactive group h-full gap-3 px-4 py-3.5'>
              <div className='flex items-start justify-between gap-2'>
                <div className='flex size-8 items-center justify-center rounded-md border border-border bg-muted/60 text-primary'>
                  <Icon className='size-4' aria-hidden='true' />
                </div>
                <Badge
                  variant='secondary'
                  className={
                    isWorkspace
                      ? 'bg-primary/10 text-[11px] font-medium text-primary'
                      : 'text-[11px] font-medium text-muted-foreground'
                  }
                >
                  {isWorkspace
                    ? t('dashboard.workspaceDomainTag')
                    : t('dashboard.platformDomainTag')}
                </Badge>
              </div>
              <div className='space-y-0.5'>
                <div className='flex items-center justify-between gap-2'>
                  <span className='truncate text-sm font-semibold text-foreground'>
                    {entry.title}
                  </span>
                  <ArrowUpRight
                    className='size-3.5 shrink-0 text-muted-foreground transition-colors duration-150 group-hover:text-primary'
                    aria-hidden='true'
                  />
                </div>
                <p className='truncate text-xs text-muted-foreground'>
                  {entry.groupTitle || t('nav.overview')}
                </p>
              </div>
            </Card>
          )

          return entry.external ? (
            <a
              key={String(entry.url)}
              href={String(entry.url)}
              className='block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
            >
              {inner}
            </a>
          ) : (
            <Link
              key={String(entry.url)}
              to={entry.url}
              className='block rounded-lg focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
            >
              {inner}
            </Link>
          )
        })}
      </div>
    </section>
  )
}

function PersonalDashboard() {
  const { t } = useI18n()
  const { user, roles } = useAuthStore((s) => s.auth)
  const { setOpen } = useAgentCopilot()
  const [mode, setMode] = useState<WorkspaceMode>('direct')

  const switchMode = (next: WorkspaceMode) => {
    setMode(next)
    if (next === 'agent') setOpen(false)
  }

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main className='space-y-4'>
        <PageHeader
          title={t('dashboard.personalWelcome', {
            name: user?.display_name || user?.username || '',
          })}
          description={t('dashboard.workspaceSubtitle')}
          actions={
            <>
              <WorkspaceModeToggle mode={mode} onChange={switchMode} />
              <Button variant='outline' size='sm' asChild>
                <Link to='/settings'>{t('dashboard.goProfile')}</Link>
              </Button>
            </>
          }
        />

        {mode === 'agent' ? (
          <AICopilotWorkspace />
        ) : (
          <>
            <OmniIntentBar onSwitchToAgent={() => switchMode('agent')} />

            <Card>
              <CardHeader>
                <CardTitle className='text-sm font-semibold'>
                  {t('dashboard.myProfileTitle')}
                </CardTitle>
              </CardHeader>
              <CardContent className='flex flex-wrap items-center gap-4'>
                <Avatar className='size-14 border border-border'>
                  <AvatarImage src={user?.avatar_url} />
                  <AvatarFallback className='bg-primary/10 font-semibold text-primary'>
                    {(user?.display_name || user?.username || 'U')
                      .slice(0, 2)
                      .toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div className='min-w-0 flex-1 space-y-1.5'>
                  <div className='flex flex-wrap items-center gap-2'>
                    <span className='text-base font-semibold'>
                      {user?.display_name || user?.username}
                    </span>
                    {user?.code && (
                      <Badge variant='outline' className='font-mono text-xs'>
                        {user.code}
                      </Badge>
                    )}
                    <Badge variant='secondary' className='text-xs'>
                      {user?.source || 'local'}
                    </Badge>
                  </div>
                  <div className='text-xs text-muted-foreground'>
                    {[user?.email, user?.phone].filter(Boolean).join(' · ')}
                  </div>
                  <div className='flex flex-wrap items-center gap-1.5'>
                    <span className='text-xs text-muted-foreground'>
                      {t('dashboard.myRoles')}:
                    </span>
                    {roles.map((r) => (
                      <Badge key={r} variant='secondary' className='text-xs'>
                        {r}
                      </Badge>
                    ))}
                  </div>
                </div>
              </CardContent>
            </Card>

            <AuthorizedModulesGrid />
            <PersonnelStatistics />
          </>
        )}
      </Main>
    </>
  )
}

function AdminDashboard() {
  const { t } = useI18n()
  const { user, roles } = useAuthStore((s) => s.auth)
  const { setOpen } = useAgentCopilot()
  const [mode, setMode] = useState<WorkspaceMode>('direct')

  const switchMode = (next: WorkspaceMode) => {
    setMode(next)
    if (next === 'agent') setOpen(false)
  }

  const canReadSystem = useAuthStore((s) =>
    s.auth.hasPermission('api:platform.system.info')
  )
  const canSeeOverview = useAuthStore((s) =>
    s.auth.hasPermission('ui:dashboard:overview')
  )
  const canSeeOrgDepth = useAuthStore((s) =>
    s.auth.hasPermission('ui:dashboard:org_depth')
  )
  const sysInfoQuery = useQuery({
    enabled: canReadSystem,
    queryKey: ['system-info'],
    queryFn: () => apiGet<SystemInfo>('/api/v1/system/info'),
  })
  const sysInfo = sysInfoQuery.data

  const statsQuery = useQuery({
    queryKey: ['stats-overview'],
    queryFn: () => apiGet<OverviewStats>('/api/v1/stats/overview'),
  })
  const stats = statsQuery.data

  const canReadAudit = useAuthStore(
    (s) =>
      s.auth.hasPermission('api:audit.log.list') &&
      s.auth.hasPermission('ui:dashboard:activity')
  )
  const auditQuery = useQuery({
    enabled: canReadAudit,
    queryKey: ['audit-recent'],
    queryFn: () =>
      apiGet<{
        items: Array<{
          id: string
          action: string
          principal_kind: string
          principal_id: string
          actor_id?: string
          status_code: number
          created_at: string
        }>
        total: number
      }>('/api/v1/audit-logs', { page: 1, page_size: 6 }),
  })
  const auditPage = auditQuery.data

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main className='space-y-4'>
        <PageHeader
          title={t('dashboard.workspaceTitle')}
          description={t('dashboard.currentUser', {
            name: user?.display_name || user?.username || 'Admin',
            roles: roles.join(', ') || 'super_admin',
          })}
          badge={
            sysInfo ? (
              <Badge
                variant={
                  sysInfo.mode === 'distributed' ? 'default' : 'secondary'
                }
                className='text-[11px]'
              >
                {t('dashboard.deployMode', {
                  mode: sysInfo.mode.toUpperCase(),
                })}
              </Badge>
            ) : null
          }
          actions={
            <WorkspaceModeToggle mode={mode} onChange={switchMode} />
          }
        />

        {mode === 'agent' ? (
          <AICopilotWorkspace stats={stats} />
        ) : (
          <>
            <OmniIntentBar onSwitchToAgent={() => switchMode('agent')} />

            {canSeeOverview && (
              <div className='grid gap-3 sm:grid-cols-2 lg:grid-cols-3'>
                <MetricCard
                  loading={statsQuery.isLoading}
                  label={t('dashboard.totalOrgs')}
                  value={stats?.orgs_total?.toLocaleString() ?? '-'}
                  description={t('dashboard.totalOrgsDesc', {
                    levels: stats?.org_levels ?? 1,
                    maxDepth: Math.max(0, (stats?.org_levels ?? 1) - 1),
                  })}
                  statusNote={
                    statsQuery.error ? t('common.loadFailed') : undefined
                  }
                  icon={<Building2 className='size-4 text-muted-foreground' />}
                />
                <MetricCard
                  loading={statsQuery.isLoading}
                  label={t('dashboard.totalPositions')}
                  value={stats?.positions_total?.toLocaleString() ?? '-'}
                  description={t('dashboard.totalPositionsDesc')}
                  statusNote={
                    statsQuery.error ? t('common.loadFailed') : undefined
                  }
                  icon={<Briefcase className='size-4 text-muted-foreground' />}
                />
                <MetricCard
                  loading={statsQuery.isLoading}
                  label={t('dashboard.totalRolesAndAudit')}
                  value={
                    stats
                      ? `${stats.roles_total.toLocaleString()} / ${stats.audit_total.toLocaleString()}`
                      : '-'
                  }
                  description={t('dashboard.totalRolesDesc')}
                  statusNote={
                    statsQuery.error ? t('common.loadFailed') : undefined
                  }
                  icon={<KeyRound className='size-4 text-muted-foreground' />}
                />
              </div>
            )}

            <AuthorizedModulesGrid />

            <div className='grid gap-3 lg:grid-cols-2'>
              {canSeeOrgDepth && (
                <Card>
                  <CardHeader>
                    <CardTitle className='text-sm font-semibold'>
                      {t('dashboard.orgDepthDist')}
                    </CardTitle>
                    <CardDescription>
                      {t('dashboard.orgDepthDesc')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <QueryState
                      isLoading={statsQuery.isLoading}
                      isFetching={statsQuery.isFetching}
                      error={statsQuery.error}
                      isEmpty={!stats?.orgs_by_depth?.length}
                      emptyText={t('common.noData')}
                      onRetry={() => void statsQuery.refetch()}
                      skeleton={<ChartSkeleton height={220} />}
                    >
                      {stats?.orgs_by_depth?.length ? (
                        <Suspense fallback={<ChartSkeleton height={220} />}>
                          <OrgDepthChart data={stats.orgs_by_depth} />
                        </Suspense>
                      ) : null}
                    </QueryState>
                  </CardContent>
                </Card>
              )}

              <PersonnelStatistics />
            </div>

            <div className='grid gap-3 lg:grid-cols-2'>
              {canReadSystem && (
                <Card>
                  <CardHeader>
                    <CardTitle className='flex items-center gap-2 text-sm font-semibold'>
                      <Server className='size-4 text-primary' />{' '}
                      {t('dashboard.driversTitle')}
                    </CardTitle>
                    <CardDescription>
                      {t('dashboard.driversDesc')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <QueryState
                      isLoading={sysInfoQuery.isLoading}
                      isFetching={sysInfoQuery.isFetching}
                      error={sysInfoQuery.error}
                      onRetry={() => void sysInfoQuery.refetch()}
                      skeleton={
                        <div className='grid grid-cols-2 gap-2.5'>
                          <Skeleton className='h-9 w-full' />
                          <Skeleton className='h-9 w-full' />
                          <Skeleton className='h-9 w-full' />
                          <Skeleton className='h-9 w-full' />
                          <Skeleton className='col-span-2 h-9 w-full' />
                        </div>
                      }
                    >
                      {sysInfo ? (
                        <div className='grid grid-cols-2 gap-2.5 text-sm'>
                          {Object.entries(sysInfo.drivers).map(([k, v]) => (
                            <div
                              key={k}
                              className='flex items-center justify-between rounded-md border border-border bg-muted/35 px-3 py-2'
                            >
                              <span className='font-mono text-xs text-muted-foreground'>
                                {k}
                              </span>
                              <Badge
                                variant='outline'
                                className='font-mono text-[11px]'
                              >
                                {String(v)}
                              </Badge>
                            </div>
                          ))}
                          <div className='col-span-2 flex items-center justify-between gap-2 rounded-md border border-border bg-muted/45 px-3 py-2'>
                            <span className='flex shrink-0 items-center gap-1.5 text-xs font-medium'>
                              <ShieldCheck className='size-3.5 text-primary' />{' '}
                              OIDC Issuer
                            </span>
                            <span className='truncate font-mono text-xs text-muted-foreground'>
                              {sysInfo.issuer}
                            </span>
                          </div>
                        </div>
                      ) : null}
                    </QueryState>
                  </CardContent>
                </Card>
              )}

              {canReadAudit && (
                <Card>
                  <CardHeader>
                    <CardTitle className='flex items-center gap-2 text-sm font-semibold'>
                      <Activity className='size-4 text-primary' />{' '}
                      {t('dashboard.recentAuditTitle')}
                    </CardTitle>
                    <CardDescription>
                      {t('dashboard.recentAuditDesc')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <QueryState
                      isLoading={auditQuery.isLoading}
                      isFetching={auditQuery.isFetching}
                      error={auditQuery.error}
                      isEmpty={!auditPage?.items?.length}
                      emptyText={t('dashboard.noAudit')}
                      onRetry={() => void auditQuery.refetch()}
                      skeleton={
                        <div className='space-y-2.5'>
                          <Skeleton className='h-10 w-full' />
                          <Skeleton className='h-10 w-full' />
                          <Skeleton className='h-10 w-full' />
                          <Skeleton className='h-10 w-full' />
                        </div>
                      }
                    >
                      <div className='divide-y divide-border text-sm'>
                        {auditPage?.items?.map((it) => (
                          <div
                            key={it.id}
                            className='flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0'
                          >
                            <div className='min-w-0'>
                              <div className='truncate font-mono text-xs font-medium'>
                                {it.action}
                              </div>
                              <div className='truncate text-xs text-muted-foreground'>
                                {it.principal_kind}:{it.principal_id || 'anon'}
                                {it.actor_id ? ` (act: ${it.actor_id})` : ''}
                              </div>
                            </div>
                            <Badge
                              variant={
                                it.status_code < 400
                                  ? 'secondary'
                                  : 'destructive'
                              }
                              className='shrink-0 tabular-nums'
                            >
                              {it.status_code}
                            </Badge>
                          </div>
                        ))}
                      </div>
                    </QueryState>
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        )}
      </Main>
    </>
  )
}

function PersonnelStatistics() {
  const { t } = useI18n()
  const canRender = useAuthStore(
    (s) =>
      s.auth.hasPermission('ui:dashboard:user_stats') &&
      s.auth.hasPermission('api:org.user.stats')
  )
  const stats = useQuery({
    queryKey: ['stats-personnel'],
    queryFn: () => apiGet<PersonnelStats>('/api/v1/stats/users'),
    enabled: canRender,
  })
  if (!canRender) return null
  return (
    <Card>
      <CardHeader>
        <CardTitle className='flex items-center gap-2 text-sm font-semibold'>
          <Users className='size-4 text-primary' />
          {t('access.actions.statsCard')}
        </CardTitle>
        <CardDescription>{t('access.personnelStatsHint')}</CardDescription>
      </CardHeader>
      <CardContent className='space-y-3'>
        <QueryState
          isLoading={stats.isLoading}
          isFetching={stats.isFetching}
          error={stats.error}
          onRetry={() => void stats.refetch()}
          skeleton={
            <div className='space-y-3'>
              <div className='space-y-1.5'>
                <Skeleton className='h-7 w-24' />
                <Skeleton className='h-3.5 w-48' />
              </div>
              <ChartSkeleton height={150} />
              <div className='grid gap-2.5 sm:grid-cols-2'>
                <Skeleton className='h-20 w-full' />
                <Skeleton className='h-20 w-full' />
              </div>
            </div>
          }
        >
          {stats.data && (
            <>
              <div>
                <div className='text-2xl font-semibold tracking-tight tabular-nums'>
                  {stats.data.users_total.toLocaleString()}
                </div>
                <div className='text-xs text-muted-foreground'>
                  {t('dashboard.totalUsersDesc', {
                    active: stats.data.users_active.toLocaleString(),
                  })}
                </div>
              </div>
              {!!stats.data.users_by_source?.length && (
                <Suspense fallback={<ChartSkeleton height={150} />}>
                  <UserSourceChart data={stats.data.users_by_source} />
                </Suspense>
              )}
              <div className='grid gap-2.5 sm:grid-cols-2'>
                <PersonnelDimension
                  title={t('catalog.byStatus')}
                  data={stats.data.users_by_status}
                  label={(key) => t(`common.statusValues.${key}`)}
                />
                <PersonnelDimension
                  title={t('catalog.byGender')}
                  data={stats.data.users_by_gender}
                  label={(key) => t(`users.${key || 'unknown'}`)}
                />
                <PersonnelDimension
                  title={t('catalog.byOrganization')}
                  data={stats.data.users_by_organization}
                  label={(key) => key || t('catalog.noOrganization')}
                />
              </div>
            </>
          )}
        </QueryState>
      </CardContent>
    </Card>
  )
}

function PersonnelDimension({
  title,
  data,
  label,
}: {
  title: string
  data: Array<{ key: string; count: number }>
  label: (key: string) => string
}) {
  if (!data?.length) return null
  return (
    <section className='min-w-0 space-y-1 rounded-md border border-border bg-muted/35 p-2.5'>
      <h3 className='text-xs font-medium text-muted-foreground'>{title}</h3>
      {data.map(({ key, count }) => (
        <div
          key={key}
          className='flex items-center justify-between gap-2 text-xs'
        >
          <span className='truncate' title={label(key)}>
            {label(key)}
          </span>
          <span className='font-medium tabular-nums'>
            {count.toLocaleString()}
          </span>
        </div>
      ))}
    </section>
  )
}
