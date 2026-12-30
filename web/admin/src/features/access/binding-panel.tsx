import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { Plus, RotateCcw, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiPost } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { OrgTreeSelect } from '@/components/pickers/org-tree-select'
import { UserSelect } from '@/components/pickers/user-select'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { DataTableShell } from '@/components/workspace/data-table-shell'
import { DetailDrawer } from '@/components/workspace/detail-drawer'
import {
  bindingsPageSize,
  refreshAuthorization,
  bindingsQuery,
  rolesQuery,
} from './queries'
import { type Binding, type Role } from './types'

export function BindingPanel({
  role,
  userID,
}: {
  role?: Role
  userID?: string
}) {
  const { t, locale } = useI18n()
  const now = useNow()
  const qc = useQueryClient()
  const canPickOrg = useAuthStore((s) =>
    s.auth.hasPermission('api:org.organization.tree')
  )
  const canPickUser = useAuthStore((s) =>
    s.auth.hasPermission('api:org.user.list')
  )
  const isSuper = useAuthStore((s) => s.auth.isSuperAdmin)
  const canGrant =
    useAuthStore((s) => s.auth.hasPermission('api:authz.binding.grant')) &&
    isSuper
  const canRevoke =
    useAuthStore((s) => s.auth.hasPermission('api:authz.binding.revoke')) &&
    isSuper
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(bindingsPageSize)
  const [grant, setGrant] = useState(false)
  const [remove, setRemove] = useState<Binding | null>(null)
  const [flashedId, setFlashedId] = useState<string | null>(null)
  const flashTimerRef = useRef<number | null>(null)
  const [subject, setSubject] = useState<string | null>(null)
  const [roleFilter, setRoleFilter] = useState('all')
  const [org, setOrg] = useState<string | null>(null)
  const [status, setStatus] = useState('all')
  const [source, setSource] = useState('all')
  const global = !role && !userID
  const roles = useQuery({ ...rolesQuery, enabled: global })
  const activeQuery = useQuery(
    bindingsQuery(
      {
        role_id: role?.id ?? (roleFilter !== 'all' ? roleFilter : undefined),
        subject_id: userID || subject || undefined,
        scope_org_id: org || undefined,
        status: status !== 'all' ? status : undefined,
        source: source !== 'all' ? source : undefined,
      },
      page,
      pageSize
    )
  )
  const rows = activeQuery.data?.items ?? []
  const total = activeQuery.data?.total ?? 0
  const hasFilters =
    !!subject ||
    roleFilter !== 'all' ||
    !!org ||
    status !== 'all' ||
    source !== 'all'

  const triggerFlash = (id?: string) => {
    if (!id) return
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
    setFlashedId(id)
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedId(null)
      flashTimerRef.current = null
    }, 950)
  }

  const colCount =
    (!userID ? 1 : 0) + (!role ? 1 : 0) + 5 + (canRevoke ? 1 : 0)

  const resetFilters = () => {
    setSubject(null)
    setRoleFilter('all')
    setOrg(null)
    setStatus('all')
    setSource('all')
    setPage(1)
  }

  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: ['role-bindings'] })
    void qc.invalidateQueries({ queryKey: ['users'] })
    void refreshAuthorization()
  }
  const revoke = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/role-bindings/${id}`),
    onSuccess: () => {
      setRemove(null)
      toast.success(t('access.revoked'))
      invalidate()
    },
    onError: (e) => toast.error(e.message),
  })
  const date = new Intl.DateTimeFormat(locale, {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  return (
    <div className='min-w-0 space-y-3'>
      <DataTableShell
        isLoading={activeQuery.isLoading}
        isFetching={activeQuery.isFetching}
        skeletonColumns={colCount}
        toolbar={
          <div className='flex w-full flex-wrap items-center justify-between gap-2'>
            <p className='min-w-0 text-xs text-muted-foreground'>
              {global ? t('catalog.visibleGrants') : t('access.bindingHint')}
            </p>
            <div className='flex shrink-0 items-center gap-2'>
              {global && hasFilters && (
                <Button
                  size='sm'
                  variant='ghost'
                  className='h-8 text-xs text-muted-foreground'
                  onClick={resetFilters}
                >
                  <RotateCcw className='size-3.5' />
                  {t('common.reset')}
                </Button>
              )}
              {canGrant && (!role || role.status === 'active') && (
                <Button
                  size='sm'
                  className='h-8'
                  onClick={() => setGrant(true)}
                >
                  <Plus className='size-3.5' />
                  {t('access.grant')}
                </Button>
              )}
            </div>
          </div>
        }
        banner={
          global ? (
            <div className='grid gap-2.5 py-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5'>
              {canPickUser && (
                <div className='min-w-0 space-y-1'>
                  <Label className='text-[11px] text-muted-foreground'>
                    {t('access.user')}
                  </Label>
                  <UserSelect
                    className='[&_button]:h-8 [&_button]:text-xs'
                    value={subject}
                    onChange={(id) => {
                      setSubject(id)
                      setPage(1)
                    }}
                  />
                </div>
              )}
              <div className='min-w-0 space-y-1'>
                <Label
                  htmlFor='grant-role-filter'
                  className='text-[11px] text-muted-foreground'
                >
                  {t('access.role')}
                </Label>
                <Select
                  value={roleFilter}
                  onValueChange={(value) => {
                    setRoleFilter(value)
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    id='grant-role-filter'
                    className='h-8 w-full text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='all'>{t('catalog.allRoles')}</SelectItem>
                    {(roles.data ?? []).map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              {canPickOrg && (
                <div className='min-w-0 space-y-1'>
                  <Label className='text-[11px] text-muted-foreground'>
                    {t('roles.scopeOrg')}
                  </Label>
                  <OrgTreeSelect
                    className='[&_button]:h-8 [&_button]:text-xs'
                    value={org}
                    onChange={(id) => {
                      setOrg(id)
                      setPage(1)
                    }}
                  />
                </div>
              )}
              <div className='min-w-0 space-y-1'>
                <Label
                  htmlFor='grant-status-filter'
                  className='text-[11px] text-muted-foreground'
                >
                  {t('common.status')}
                </Label>
                <Select
                  value={status}
                  onValueChange={(value) => {
                    setStatus(value)
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    id='grant-status-filter'
                    className='h-8 w-full text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='all'>
                      {t('catalog.allStatuses')}
                    </SelectItem>
                    <SelectItem value='active'>{t('common.active')}</SelectItem>
                    <SelectItem value='expired'>
                      {t('access.expired')}
                    </SelectItem>
                    <SelectItem value='disabled'>
                      {t('common.disabled')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className='min-w-0 space-y-1'>
                <Label
                  htmlFor='grant-source-filter'
                  className='text-[11px] text-muted-foreground'
                >
                  {t('access.source')}
                </Label>
                <Select
                  value={source}
                  onValueChange={(value) => {
                    setSource(value)
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    id='grant-source-filter'
                    className='h-8 w-full text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='all'>
                      {t('catalog.allSources')}
                    </SelectItem>
                    {['manual', 'orgsync', 'sso', 'seed', 'legacy_unknown'].map(
                      (value) => (
                        <SelectItem key={value} value={value}>
                          {sourceLabel(t, value)}
                        </SelectItem>
                      )
                    )}
                  </SelectContent>
                </Select>
              </div>
            </div>
          ) : undefined
        }
        pagination={{
          page,
          pageSize,
          total,
          pageSizeOptions: [15, 30, 50],
          onPageChange: setPage,
          onPageSizeChange: setPageSize,
        }}
        bodyClassName='max-h-[58svh]'
      >
        <table className='w-full border-separate border-spacing-0 text-xs'>
          <thead>
            <tr className='text-start text-muted-foreground'>
              {[
                ...(!userID ? ['access.user'] : []),
                ...(!role ? ['access.role'] : []),
                'roles.scopeOrg',
                'roles.expiresAt',
                'access.source',
                'common.status',
                'catalog.grantedAt',
              ].map((key) => (
                <th
                  className='px-3.5 py-2.5 text-start font-semibold whitespace-nowrap'
                  key={key}
                >
                  {t(key)}
                </th>
              ))}
              {canRevoke && (
                <th className='px-3.5 py-2.5 text-right font-semibold whitespace-nowrap'>
                  {t('access.revoke')}
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {activeQuery.error ? (
              <tr>
                <td colSpan={colCount} className='px-4 py-6'>
                  <QueryState
                    error={activeQuery.error}
                    isFetching={activeQuery.isFetching}
                    onRetry={() => void activeQuery.refetch()}
                  />
                </td>
              </tr>
            ) : !rows.length ? (
              <tr>
                <td colSpan={colCount} className='px-4 py-8'>
                  <QueryState
                    isEmpty
                    emptyText={t('common.noResults')}
                    emptyAction={
                      global && hasFilters ? (
                        <Button
                          type='button'
                          size='sm'
                          variant='outline'
                          onClick={resetFilters}
                        >
                          <RotateCcw className='size-3.5' />
                          {t('common.reset')}
                        </Button>
                      ) : canGrant && (!role || role.status === 'active') ? (
                        <Button
                          type='button'
                          size='sm'
                          onClick={() => setGrant(true)}
                        >
                          <Plus className='size-3.5' />
                          {t('access.grant')}
                        </Button>
                      ) : undefined
                    }
                  />
                </td>
              </tr>
            ) : (
              rows.map((binding) => {
                const expired =
                  !!binding.expires_at &&
                  Date.parse(binding.expires_at) <= now
                const inactive = expired || binding.role_status !== 'active'
                const name =
                  binding.subject_name ||
                  binding.subject_username ||
                  binding.subject_id
                const badgeStatus = expired
                  ? 'warning'
                  : inactive
                    ? 'disabled'
                    : 'active'
                const badgeLabel = t(
                  expired
                    ? 'access.expired'
                    : inactive
                      ? 'common.disabled'
                      : 'common.active'
                )
                return (
                  <tr
                    key={binding.id}
                    data-flash={flashedId === binding.id ? 'true' : undefined}
                    className='transition-colors hover:bg-muted/35'
                  >
                    {!userID && (
                      <td className='border-b border-border px-3.5 py-2.5 align-middle'>
                        <div className='font-medium text-foreground'>
                          {name}
                        </div>
                        {binding.subject_username && (
                          <div className='font-mono text-[11px] text-muted-foreground'>
                            {binding.subject_username}
                          </div>
                        )}
                      </td>
                    )}
                    {!role && (
                      <td className='border-b border-border px-3.5 py-2.5 align-middle font-medium text-foreground'>
                        {binding.role_name || binding.role_code}
                      </td>
                    )}
                    <td className='border-b border-border px-3.5 py-2.5 align-middle'>
                      {binding.scope_org_id ? (
                        <>
                          <span className='font-medium break-all text-foreground'>
                            {binding.scope_org_name || binding.scope_org_id}
                            {binding.scope_org_code &&
                              ` (${binding.scope_org_code})`}
                          </span>
                          <div className='text-[11px] text-muted-foreground'>
                            {t(
                              binding.include_children
                                ? 'roles.includeChildren'
                                : 'access.singleOrg'
                            )}
                          </div>
                        </>
                      ) : (
                        <span className='text-muted-foreground'>
                          {t('access.noOrgCap')}
                        </span>
                      )}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 align-middle whitespace-nowrap text-muted-foreground tabular-nums'>
                      {binding.expires_at
                        ? date.format(new Date(binding.expires_at))
                        : t('roles.permanent')}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 align-middle whitespace-nowrap text-muted-foreground'>
                      {sourceLabel(t, binding.source)}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 align-middle whitespace-nowrap'>
                      <StatusBadge status={badgeStatus} label={badgeLabel} />
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 align-middle whitespace-nowrap text-muted-foreground tabular-nums'>
                      {date.format(new Date(binding.created_at))}
                    </td>
                    {canRevoke && (
                      <td className='border-b border-border px-3.5 py-2.5 text-right align-middle'>
                        {binding.subject_kind === 'user' && (
                          <Button
                            size='icon'
                            variant='ghost'
                            className='size-7 text-muted-foreground hover:text-destructive'
                            aria-label={t('access.revoke')}
                            onClick={() => setRemove(binding)}
                          >
                            <Trash2 className='size-3.5' />
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </DataTableShell>

      {grant && canGrant && (
        <GrantDrawer
          role={role}
          userID={userID}
          close={() => setGrant(false)}
          onGranted={(id) => {
            triggerFlash(id)
            invalidate()
          }}
        />
      )}
      <ConfirmDialog
        open={!!remove && canRevoke}
        onOpenChange={(open) => !open && setRemove(null)}
        title={t('roles.unbindTitle')}
        desc={t('access.revokeHint')}
        destructive
        cancelBtnText={t('common.cancel')}
        confirmText={t('access.revoke')}
        isLoading={revoke.isPending}
        handleConfirm={() => remove && revoke.mutate(remove.id)}
      />
    </div>
  )
}

function sourceLabel(t: (key: string) => string, source: string) {
  const key = `access.sources.${source}`
  const label = t(key)
  return label !== key ? label : source || t('access.sources.legacy')
}

function GrantDrawer({
  role,
  userID,
  close,
  onGranted,
}: {
  role?: Role
  userID?: string
  close: () => void
  onGranted: (bindingId?: string) => void
}) {
  const { t } = useI18n()
  const now = useNow()
  const [subject, setSubject] = useState(userID ?? '')
  const [roleID, setRoleID] = useState(role?.id ?? '')
  const [org, setOrg] = useState<string | null>(null)
  const [includeChildren, setIncludeChildren] = useState(false)
  const [expires, setExpires] = useState('')
  const roles = useQuery({ ...rolesQuery, enabled: !role })
  const selected = role ?? roles.data?.find((item) => item.id === roleID)
  const superRole = selected?.code === 'super_admin'
  const expiration = expires ? new Date(expires) : null
  const validDate = !expiration || expiration.getTime() > now
  const grant = useMutation({
    mutationFn: () =>
      apiPost<Binding>('/api/v1/role-bindings', {
        subject_kind: 'user',
        subject_id: subject,
        role_id: roleID,
        scope_org_id: superRole ? null : org,
        include_children: !superRole && !!org && includeChildren,
        expires_at: superRole ? null : (expiration?.toISOString() ?? null),
      }),
    onSuccess: (created) => {
      toast.success(t('access.granted'))
      onGranted(created?.id)
      close()
    },
    onError: (e) => toast.error(e.message),
  })
  return (
    <DetailDrawer
      open
      onOpenChange={(open) => {
        if (!open && !grant.isPending) close()
      }}
      title={t('access.grant')}
      description={t('access.grantHint')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            disabled={grant.isPending}
            onClick={close}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='grant-binding-form'
            loading={grant.isPending}
            disabled={!subject || !roleID || (!superRole && !validDate)}
          >
            {t('access.grant')}
          </Button>
        </>
      }
    >
      <form
        id='grant-binding-form'
        onSubmit={(e) => {
          e.preventDefault()
          if (subject && roleID && (superRole || validDate) && !grant.isPending)
            grant.mutate()
        }}
        className='space-y-3.5'
      >
        {!userID && (
          <div className='space-y-1.5'>
            <Label>{t('access.user')}</Label>
            <UserSelect
              value={subject}
              onChange={(id) => setSubject(id ?? '')}
            />
          </div>
        )}
        {!role && (
          <div className='space-y-1.5'>
            <Label>{t('access.role')}</Label>
            <Select value={roleID} onValueChange={setRoleID}>
              <SelectTrigger className='w-full'>
                <SelectValue placeholder={t('access.role')} />
              </SelectTrigger>
              <SelectContent>
                {roles.data
                  ?.filter((item) => item.status === 'active')
                  .map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.name} ({item.code})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {superRole ? (
          <p className='rounded-md border border-border bg-muted/35 p-3 text-xs text-muted-foreground'>
            {t('access.superPermanent')}
          </p>
        ) : (
          <>
            <div className='space-y-1.5'>
              <Label>{t('roles.scopeOrg')}</Label>
              <OrgTreeSelect
                value={org}
                onChange={(id) => {
                  setOrg(id)
                  setIncludeChildren(false)
                }}
                placeholder={t('access.noOrgCap')}
              />
            </div>
            <Label className='flex items-center gap-2 text-xs'>
              <Checkbox
                checked={includeChildren && !!org}
                disabled={!org}
                onCheckedChange={(value) => setIncludeChildren(value === true)}
              />
              {t('roles.includeChildren')}
            </Label>
            <div className='space-y-1.5'>
              <Label htmlFor='binding-expiration'>{t('roles.expiresAt')}</Label>
              <Input
                id='binding-expiration'
                type='datetime-local'
                value={expires}
                onChange={(event) => setExpires(event.target.value)}
              />
              {!validDate && (
                <p className='text-xs text-destructive'>
                  {t('access.futureExpiry')}
                </p>
              )}
            </div>
          </>
        )}
      </form>
    </DetailDrawer>
  )
}

function useNow() {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}
