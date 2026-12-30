import { useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import {
  CheckCircle2,
  RotateCcw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Wrench,
} from 'lucide-react'
import { toast } from 'sonner'
import { apiGet, apiPut } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { QueryState } from '@/components/query-state'

export interface AgentToolPolicyItem {
  name: string
  title: string
  description: string
  category: string
  risk_level: 'read' | 'confirm'
  required_perm?: string
  require_confirm: boolean
  is_override: boolean
  updated_by?: string
  updated_at?: string
}

const CATEGORY_ORDER = [
  'org',
  'authz',
  'iam',
  'orgsync',
  'meta',
  'system',
] as const

const CATEGORY_I18N_KEY = {
  org: 'toolPolicy.catOrg',
  authz: 'toolPolicy.catAuthz',
  iam: 'toolPolicy.catIam',
  orgsync: 'toolPolicy.catOrgsync',
  meta: 'toolPolicy.catMeta',
  system: 'toolPolicy.catSystem',
} as const

function ToolPolicySkeleton() {
  return (
    <div className='space-y-4'>
      {[0, 1].map((groupIdx) => (
        <Card key={groupIdx} className='gap-0 overflow-hidden py-0'>
          <div className='flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5'>
            <Skeleton className='h-4 w-28' />
            <Skeleton className='h-3.5 w-14' />
          </div>
          <div className='divide-y divide-border'>
            {[0, 1, 2].map((rowIdx) => (
              <div
                key={rowIdx}
                className='flex items-center justify-between gap-4 px-4 py-3'
              >
                <div className='min-w-0 flex-1 space-y-2'>
                  <div className='flex items-center gap-2'>
                    <Skeleton className='h-4 w-32' />
                    <Skeleton className='h-4 w-28' />
                    <Skeleton className='h-4 w-24' />
                  </div>
                  <Skeleton className='h-3.5 w-3/4' />
                </div>
                <Skeleton className='h-5 w-20 shrink-0' />
              </div>
            ))}
          </div>
        </Card>
      ))}
    </div>
  )
}

export function ToolPolicyPanel({ canManage }: { canManage: boolean }) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const [keyword, setKeyword] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<string>('all')
  const [riskFilter, setRiskFilter] = useState<'all' | 'confirm' | 'read'>(
    'all'
  )
  const [autoApproveTarget, setAutoApproveTarget] =
    useState<AgentToolPolicyItem | null>(null)
  const [flashedToolName, setFlashedToolName] = useState<string | null>(null)
  const flashTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
    }
  }, [])

  const triggerRowFlash = (toolName: string) => {
    setFlashedToolName(toolName)
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedToolName(null)
    }, 1800)
  }

  const policyQuery = useQuery({
    queryKey: ['agent-tool-policies'],
    queryFn: () => apiGet<AgentToolPolicyItem[]>('/api/v1/agent/tool-policies'),
  })

  const toggleMut = useMutation({
    mutationFn: ({
      toolName,
      requireConfirm,
    }: {
      toolName: string
      requireConfirm: boolean
    }) =>
      apiPut<AgentToolPolicyItem>(
        `/api/v1/agent/tool-policies/${encodeURIComponent(toolName)}`,
        { require_confirm: requireConfirm }
      ),
    onSuccess: (updated) => {
      setAutoApproveTarget(null)
      triggerRowFlash(updated.name)
      toast.success(
        updated.require_confirm
          ? t('toolPolicy.toastRequireConfirm', { title: updated.title })
          : t('toolPolicy.toastAutoAllowed', { title: updated.title })
      )
      void qc.invalidateQueries({ queryKey: ['agent-tool-policies'] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const items = useMemo(() => policyQuery.data ?? [], [policyQuery.data])

  const stats = useMemo(() => {
    const readCount = items.filter((i) => i.risk_level === 'read').length
    const confirmCount = items.filter((i) => i.risk_level === 'confirm').length
    const autoAllowedCount = items.filter(
      (i) => i.risk_level === 'confirm' && !i.require_confirm
    ).length
    return { total: items.length, readCount, confirmCount, autoAllowedCount }
  }, [items])

  const hasFilters =
    keyword.trim().length > 0 ||
    categoryFilter !== 'all' ||
    riskFilter !== 'all'

  const resetFilters = () => {
    setKeyword('')
    setCategoryFilter('all')
    setRiskFilter('all')
  }

  const grouped = useMemo(() => {
    const kw = keyword.trim().toLowerCase()
    const filtered = items.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) {
        return false
      }
      if (riskFilter !== 'all' && item.risk_level !== riskFilter) {
        return false
      }
      if (kw) {
        const hay =
          `${item.name} ${item.title} ${item.description} ${item.required_perm ?? ''}`.toLowerCase()
        if (!hay.includes(kw)) return false
      }
      return true
    })

    const map = new Map<string, AgentToolPolicyItem[]>()
    for (const item of filtered) {
      const cat = item.category || 'system'
      const list = map.get(cat) ?? []
      list.push(item)
      map.set(cat, list)
    }

    return CATEGORY_ORDER.filter((c) => map.has(c)).map((cat) => ({
      category: cat,
      label: t(CATEGORY_I18N_KEY[cat]),
      items: (map.get(cat) ?? []).sort((a, b) => {
        if (a.risk_level !== b.risk_level) {
          return a.risk_level === 'confirm' ? -1 : 1
        }
        return a.name.localeCompare(b.name)
      }),
    }))
  }, [items, keyword, categoryFilter, riskFilter, t])

  return (
    <div className='space-y-4'>
      {/* Policy Governance Banner */}
      <Card className='gap-2 px-4 py-3.5'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <div className='flex items-center gap-2'>
            <ShieldCheck className='size-4 text-primary' />
            <span className='text-sm font-semibold'>
              {t('toolPolicy.bannerTitle')}
            </span>
          </div>
          <div className='flex flex-wrap items-center gap-2 text-xs tabular-nums'>
            <Badge variant='secondary'>
              {t('toolPolicy.totalBadge', { count: stats.total })}
            </Badge>
            <Badge variant='info'>
              {t('toolPolicy.readBadge', { count: stats.readCount })}
            </Badge>
            <Badge variant='outline'>
              {t('toolPolicy.confirmBadge', { count: stats.confirmCount })}
            </Badge>
            {stats.autoAllowedCount > 0 && (
              <Badge variant='warning'>
                {t('toolPolicy.autoAllowedBadge', {
                  count: stats.autoAllowedCount,
                })}
              </Badge>
            )}
          </div>
        </div>
        <p className='text-xs leading-relaxed text-muted-foreground'>
          {t('toolPolicy.bannerDescPrefix')}
          <strong className='font-medium text-foreground'>
            {t('toolPolicy.bannerDescReadStrong')}
          </strong>
          {t('toolPolicy.bannerDescMiddle')}
          <strong className='font-medium text-foreground'>
            {t('toolPolicy.bannerDescConfirmStrong')}
          </strong>
          {t('toolPolicy.bannerDescSuffix')}
        </p>
      </Card>

      {/* Filter Toolbar */}
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <div className='flex flex-wrap items-center gap-1.5'>
          <button
            type='button'
            aria-pressed={categoryFilter === 'all'}
            onClick={() => setCategoryFilter('all')}
            className={cn(
              'h-8 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
              categoryFilter === 'all'
                ? 'bg-primary text-primary-foreground'
                : 'border border-border bg-card text-muted-foreground hover:text-foreground'
            )}
          >
            {t('toolPolicy.catAll')}
          </button>
          {CATEGORY_ORDER.map((cat) => (
            <button
              key={cat}
              type='button'
              aria-pressed={categoryFilter === cat}
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                'h-8 rounded-md px-2.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                categoryFilter === cat
                  ? 'bg-primary text-primary-foreground'
                  : 'border border-border bg-card text-muted-foreground hover:text-foreground'
              )}
            >
              {t(CATEGORY_I18N_KEY[cat])}
            </button>
          ))}
        </div>

        <div className='flex flex-wrap items-center gap-2'>
          <div className='inline-flex h-8 items-center rounded-md border border-border bg-card p-0.5 text-xs'>
            {(
              [
                { id: 'all', label: t('toolPolicy.riskAll') },
                { id: 'confirm', label: t('toolPolicy.riskConfirm') },
                { id: 'read', label: t('toolPolicy.riskRead') },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type='button'
                aria-pressed={riskFilter === opt.id}
                onClick={() => setRiskFilter(opt.id)}
                className={cn(
                  'h-7 rounded-sm px-2.5 text-xs transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                  riskFilter === opt.id
                    ? 'bg-muted font-medium text-foreground'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <div className='relative w-56'>
            <Search className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={t('toolPolicy.searchPlaceholder')}
              aria-label={t('toolPolicy.searchPlaceholder')}
              className='h-8 bg-card pl-8 text-xs'
            />
          </div>
          {hasFilters && (
            <Button
              type='button'
              size='sm'
              variant='ghost'
              className='h-8 px-2 text-xs text-muted-foreground'
              onClick={resetFilters}
            >
              <RotateCcw className='size-3.5' />
              {t('toolPolicy.resetBtn')}
            </Button>
          )}
        </div>
      </div>

      {/* Grouped Tool List */}
      <QueryState
        isLoading={policyQuery.isLoading}
        isFetching={policyQuery.isFetching}
        error={policyQuery.error}
        onRetry={() => void policyQuery.refetch()}
        skeleton={<ToolPolicySkeleton />}
      >
        {grouped.length === 0 ? (
          <Card className='flex flex-col items-center justify-center gap-2.5 p-8 text-center'>
            <p className='text-xs text-muted-foreground'>
              {t('toolPolicy.emptyText')}
            </p>
            {hasFilters && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={resetFilters}
              >
                <RotateCcw className='size-3.5' />
                {t('toolPolicy.resetFiltersBtn')}
              </Button>
            )}
          </Card>
        ) : (
          <div className='space-y-4'>
            {grouped.map((group) => (
              <Card key={group.category} className='gap-0 overflow-hidden py-0'>
                <div className='flex items-center justify-between border-b border-border bg-muted/40 px-4 py-2.5'>
                  <span className='inline-flex items-center gap-2 text-xs font-semibold text-foreground'>
                    <Wrench className='size-3.5 text-primary' />
                    {group.label}
                  </span>
                  <span className='text-[11px] text-muted-foreground tabular-nums'>
                    {t('toolPolicy.groupCount', { count: group.items.length })}
                  </span>
                </div>
                <div className='divide-y divide-border'>
                  {group.items.map((item) => {
                    const isConfirm = item.risk_level === 'confirm'
                    const autoAllowed = isConfirm && !item.require_confirm
                    const isRowMutating =
                      toggleMut.isPending &&
                      toggleMut.variables?.toolName === item.name
                    return (
                      <div
                        key={item.name}
                        data-flash={
                          flashedToolName === item.name ? 'true' : undefined
                        }
                        className='motion-row-flash flex flex-wrap items-center justify-between gap-4 px-4 py-3 transition-colors hover:bg-muted/50'
                      >
                        <div className='min-w-0 flex-1 space-y-1'>
                          <div className='flex flex-wrap items-center gap-2'>
                            <span className='text-sm font-medium text-foreground'>
                              {item.title}
                            </span>
                            <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground'>
                              {item.name}
                            </code>
                            {isConfirm ? (
                              autoAllowed ? (
                                <Badge
                                  variant='warning'
                                  className='gap-1 text-[10px]'
                                >
                                  <ShieldAlert className='size-3' />
                                  {t('toolPolicy.badgeAutoAllowed')}
                                </Badge>
                              ) : (
                                <Badge
                                  variant='secondary'
                                  className='gap-1 text-[10px]'
                                >
                                  <ShieldCheck className='size-3 text-primary' />
                                  {t('toolPolicy.badgeNeedConfirm')}
                                </Badge>
                              )
                            ) : (
                              <Badge
                                variant='info'
                                className='gap-1 text-[10px]'
                              >
                                <CheckCircle2 className='size-3' />
                                {t('toolPolicy.badgeReadAuto')}
                              </Badge>
                            )}
                            {item.required_perm && (
                              <span className='font-mono text-[10px] text-muted-foreground'>
                                {t('toolPolicy.permPrefix', {
                                  perm: item.required_perm,
                                })}
                              </span>
                            )}
                          </div>
                          <p className='text-xs text-muted-foreground'>
                            {item.description}
                          </p>
                        </div>

                        <div className='flex shrink-0 items-center gap-3'>
                          {isConfirm ? (
                            <label className='inline-flex cursor-pointer items-center gap-2 text-xs'>
                              <span className='text-muted-foreground'>
                                {t('toolPolicy.skipConfirmLabel')}
                              </span>
                              <Switch
                                checked={autoAllowed}
                                disabled={!canManage || isRowMutating}
                                aria-busy={isRowMutating || undefined}
                                aria-label={t('toolPolicy.skipConfirmAria', {
                                  title: item.title,
                                })}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setAutoApproveTarget(item)
                                  } else {
                                    toggleMut.mutate({
                                      toolName: item.name,
                                      requireConfirm: true,
                                    })
                                  }
                                }}
                              />
                            </label>
                          ) : (
                            <span className='text-[11px] text-muted-foreground'>
                              {t('toolPolicy.readOnlyAutoText')}
                            </span>
                          )}
                        </div>
                      </div>
                    )
                  })}
                </div>
              </Card>
            ))}
          </div>
        )}
      </QueryState>

      <ConfirmDialog
        open={!!autoApproveTarget}
        onOpenChange={(open) => {
          if (!open && !toggleMut.isPending) setAutoApproveTarget(null)
        }}
        title={t('toolPolicy.confirmDialogTitle')}
        desc={t('toolPolicy.confirmDialogDesc', {
          title: autoApproveTarget?.title ?? '',
          name: autoApproveTarget?.name ?? '',
        })}
        confirmText={t('toolPolicy.confirmDialogBtn')}
        destructive
        isLoading={toggleMut.isPending}
        handleConfirm={() => {
          if (autoApproveTarget) {
            toggleMut.mutate({
              toolName: autoApproveTarget.name,
              requireConfirm: false,
            })
          }
        }}
      />
    </div>
  )
}
