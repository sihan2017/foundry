import { useRef, useState } from 'react'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import {
  KeyRound,
  MoveRight,
  Plus,
  RotateCcw,
  Search,
  Shield,
  UserCheck,
  UserX,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiGet, apiPost, apiPut } from '@/lib/api-client'
import { type OrgTreeNode } from '@/lib/org-tree'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Can } from '@/components/can'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { TopBarActions } from '@/components/top-bar-actions'
import {
  DataTableShell,
  DetailDrawer,
  PageHeader,
  RowActions,
  SplitWorkspace,
} from '@/components/workspace'
import { BindingPanel } from '@/features/access/binding-panel'
import { refreshAuthorization, rolesQuery } from '@/features/access/queries'
import { type FieldAccessMap } from '@/features/access/types'
import { BatchStatusBar } from './components/batch-status-bar'
import { contactPayload, type Contact } from './components/contacts'
import { UserCreateDrawer } from './components/user-create-drawer'
import {
  PersonnelDetailDrawer,
  ResetPasswordDialog,
  UserEditDrawer,
  UserTransferDrawer,
} from './components/user-dialogs'
import { UserOrgSidebar } from './components/user-org-sidebar'
import {
  EMPTY_CREATE_USER_FORM,
  generatePassword,
  type CreateUserFormState,
  type EditUserFormState,
  type PositionItem,
  type UserItem,
} from './components/user-types'

export function Users() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const canReadRoles = useAuthStore((s) =>
    s.auth.hasPermission('api:authz.role.list')
  )
  const canReadBindings = useAuthStore((s) =>
    s.auth.hasPermission('api:authz.binding.list')
  )
  const canReadOrgs = useAuthStore((s) =>
    s.auth.hasPermission('api:org.organization.tree')
  )
  const canCreateAPI = useAuthStore((s) =>
    s.auth.hasPermission('api:org.user.create')
  )
  const canViewDetails = useAuthStore((s) =>
    s.auth.hasPermission('api:org.user.detail')
  )
  const canChangeStatus = useAuthStore((s) =>
    s.auth.hasPermission('api:org.user.batch_status')
  )

  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [keyword, setKeyword] = useState('')
  const [orgId, setOrgId] = useState<string>('')
  const [includeChildren, setIncludeChildren] = useState(true)
  const [genderFilter, setGenderFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [sourceFilter, setSourceFilter] = useState('')
  const [roleFilter, setRoleFilter] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [editUser, setEditUser] = useState<UserItem | null>(null)
  const [roleDialogUser, setRoleDialogUser] = useState<UserItem | null>(null)
  const [detailUser, setDetailUser] = useState<UserItem | null>(null)
  const [transferUser, setTransferUser] = useState<UserItem | null>(null)
  const [transferOrg, setTransferOrg] = useState<string | null>(null)
  const [editContacts, setEditContacts] = useState<
    Partial<Record<Contact, string>>
  >({})
  const [pwdDialogUser, setPwdDialogUser] = useState<UserItem | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [statusTarget, setStatusTarget] = useState<UserItem | null>(null)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [batchTarget, setBatchTarget] = useState<'active' | 'disabled' | null>(
    null
  )
  const [batchResult, setBatchResult] = useState<{
    updated: number
    skipped: number
  } | null>(null)

  const debouncedKeyword = useDebouncedValue(keyword.trim(), 350)

  const [createForm, setCreateForm] = useState<CreateUserFormState>(
    EMPTY_CREATE_USER_FORM
  )
  const [editForm, setEditForm] = useState<EditUserFormState>({
    code: '',
    display_name: '',
    gender: 'unknown',
    title: '',
  })

  const [flashedIds, setFlashedIds] = useState<Set<string>>(() => new Set())
  const flashTimerRef = useRef<number | null>(null)
  const triggerFlash = (ids: string[]) => {
    if (!ids.length) return
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
    setFlashedIds(new Set(ids))
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedIds(new Set())
      flashTimerRef.current = null
    }, 950)
  }

  const orgTreeQuery = useQuery({
    queryKey: ['orgs-tree'],
    queryFn: () => apiGet<OrgTreeNode[]>('/api/v1/orgs/tree'),
    staleTime: 60_000,
    enabled: canReadOrgs,
  })

  const { data: roles = [] } = useQuery({
    ...rolesQuery,
    enabled: canReadRoles && canReadBindings,
  })

  const { data: positions = [] } = useQuery({
    queryKey: ['positions'],
    queryFn: () => apiGet<PositionItem[]>('/api/v1/positions'),
    enabled: canReadOrgs && createOpen,
  })

  const createContext = useQuery({
    queryKey: ['personnel-create-context', createForm.primary_org_id],
    queryFn: () =>
      apiGet<{ create_context?: { allowed: boolean; fields: FieldAccessMap } }>(
        '/api/v1/me/permissions',
        {
          endpoint_key: 'org.user.create',
          target_org_id: createForm.primary_org_id,
        }
      ),
    enabled: createOpen && canCreateAPI && !!createForm.primary_org_id,
  })
  const createAccess = createContext.data?.create_context

  const {
    data: usersPage,
    isLoading,
    isFetching,
    error: usersError,
    refetch: refetchUsers,
  } = useQuery({
    queryKey: [
      'users',
      page,
      pageSize,
      debouncedKeyword,
      canReadOrgs ? orgId : '',
      includeChildren,
      genderFilter,
      statusFilter,
      sourceFilter,
      canReadBindings ? roleFilter : '',
    ],
    queryFn: () =>
      apiGet<{
        items: UserItem[]
        total: number
        page: number
        page_size: number
      }>('/api/v1/users', {
        page,
        page_size: pageSize,
        keyword: debouncedKeyword,
        ...(orgId && canReadOrgs
          ? { org_id: orgId, include_children: String(includeChildren) }
          : {}),
        ...(genderFilter ? { gender: genderFilter } : {}),
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(sourceFilter ? { source: sourceFilter } : {}),
        ...(roleFilter && canReadBindings ? { role_code: roleFilter } : {}),
      }),
    placeholderData: keepPreviousData,
  })

  const createMut = useMutation({
    mutationFn: () =>
      apiPost('/api/v1/users', {
        code: createForm.code || undefined,
        username: createForm.username,
        display_name: createForm.display_name,
        gender: createForm.gender,
        ...contactPayload(createAccess?.fields, {
          phone: createForm.phone || undefined,
          email: createForm.email || undefined,
        }),
        title: createForm.title,
        password: createForm.password,
        primary_org_id: createForm.primary_org_id || null,
        position_id: createForm.position_id || null,
      }),
    onSuccess: () => {
      toast.success(t('users.createdMsg'))
      setCreateOpen(false)
      setCreateForm(EMPTY_CREATE_USER_FORM)
      void qc.invalidateQueries({ queryKey: ['users'] })
      void qc.invalidateQueries({ queryKey: ['orgs-tree'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const pageItems = usersPage?.items ?? []
  const currentEditUser =
    pageItems.find((u) => u.id === editUser?.id && u.capabilities.update) ??
    null
  const editableStatusRows = pageItems.filter(
    (u) => u.capabilities.change_status
  )
  const selectedVisible = selectedIds.filter((id) =>
    editableStatusRows.some((u) => u.id === id)
  )
  const allPageSelected =
    editableStatusRows.length > 0 &&
    selectedVisible.length === editableStatusRows.length

  const refreshUsers = () => {
    void qc.invalidateQueries({ queryKey: ['users'] })
    void qc.invalidateQueries({ queryKey: ['personnel-detail'] })
    void qc.invalidateQueries({ queryKey: ['stats-personnel'] })
  }

  const updateMut = useMutation({
    mutationFn: (user: UserItem) =>
      apiPut(`/api/v1/users/${user.id}`, {
        ...Object.fromEntries(
          Object.entries(editForm).filter(
            ([key, value]) => value !== editUser?.[key as keyof typeof editForm]
          )
        ),
        ...contactPayload(
          user.capabilities.fields,
          editContacts,
          editUser ?? undefined
        ),
      }),
    onSuccess: (_data, user) => {
      toast.success(t('users.updatedMsg'))
      setEditUser(null)
      triggerFlash([user.id])
      refreshUsers()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const transferMut = useMutation({
    mutationFn: (id: string) =>
      apiPost(`/api/v1/users/${id}/transfer`, { primary_org_id: transferOrg }),
    onSuccess: (_data, id) => {
      toast.success(t('access.transferred'))
      setTransferUser(null)
      triggerFlash([id])
      refreshUsers()
      void qc.invalidateQueries({ queryKey: ['orgs-tree'] })
      void refreshAuthorization()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const toggleStatusMut = useMutation({
    mutationFn: (u: UserItem) =>
      apiPost('/api/v1/users/batch-status', {
        ids: [u.id],
        status: u.status === 'active' ? 'disabled' : 'active',
      }),
    onSuccess: (_data, u) => {
      toast.success(t('users.updatedMsg'))
      setStatusTarget(null)
      triggerFlash([u.id])
      refreshUsers()
      void refreshAuthorization()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const batchStatusMut = useMutation({
    mutationFn: (status: 'active' | 'disabled') =>
      apiPost<{
        updated: string[]
        skipped: Array<{ id: string; reason: string }>
      }>('/api/v1/users/batch-status', { ids: selectedVisible, status }),
    onSuccess: (res) => {
      setBatchResult({
        updated: res.updated?.length ?? 0,
        skipped: res.skipped?.length ?? 0,
      })
      if (res.updated?.length) triggerFlash(res.updated)
      setSelectedIds([])
      setBatchTarget(null)
      refreshUsers()
      void refreshAuthorization()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const resetPwdMut = useMutation({
    mutationFn: () =>
      apiPost(`/api/v1/users/${pwdDialogUser!.id}/reset-password`, {
        password: newPassword,
      }),
    onSuccess: () => {
      toast.success(t('users.pwdResetMsg'))
      setPwdDialogUser(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const total = usersPage?.total ?? 0
  const toggleRow = (id: string) =>
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  const toggleAllPage = () =>
    setSelectedIds(allPageSelected ? [] : editableStatusRows.map((u) => u.id))
  const canCreate = Boolean(
    createForm.username.trim().length > 0 &&
      createForm.display_name.trim().length > 0 &&
      createForm.password.length >= 8 &&
      createAccess?.allowed &&
      !createContext.isFetching &&
      !createContext.error
  )

  const hasFilters = Boolean(
    keyword.trim() ||
      orgId ||
      genderFilter ||
      statusFilter ||
      sourceFilter ||
      roleFilter
  )

  const resetFilters = () => {
    setKeyword('')
    setOrgId('')
    setGenderFilter('')
    setStatusFilter('')
    setSourceFilter('')
    setRoleFilter('')
    setPage(1)
  }

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main fixed className='gap-3 py-3 sm:py-3.5'>
        <PageHeader
          title={t('users.title')}
          description={t('users.subtitle', { total: total.toLocaleString() })}
          actions={
            <Can perm='api:org.user.create'>
              <Button size='sm' onClick={() => setCreateOpen(true)}>
                <Plus className='size-3.5' /> {t('users.createBtn')}
              </Button>
            </Can>
          }
        />

        <SplitWorkspace
          aside={
            canReadOrgs ? (
              <UserOrgSidebar
                nodes={orgTreeQuery.data ?? []}
                isLoading={orgTreeQuery.isLoading}
                error={orgTreeQuery.error}
                onRetry={() => void orgTreeQuery.refetch()}
                orgId={orgId}
                onSelectOrg={(id) => {
                  setOrgId(id)
                  setPage(1)
                }}
                includeChildren={includeChildren}
                onIncludeChildrenChange={(v) => {
                  setIncludeChildren(v)
                  setPage(1)
                }}
              />
            ) : undefined
          }
        >
          <DataTableShell
            isLoading={isLoading}
            isFetching={isFetching}
            skeletonColumns={8}
            toolbar={
              <div className='flex w-full flex-wrap items-center gap-2'>
                <div className='relative min-w-[200px] flex-1'>
                  <Search className='absolute top-2 left-2.5 size-3.5 text-muted-foreground' />
                  <Input
                    placeholder={t('users.keywordPlaceholder')}
                    className='h-8 pl-8 text-xs'
                    value={keyword}
                    onChange={(e) => {
                      setKeyword(e.target.value)
                      setPage(1)
                    }}
                  />
                </div>
                <Select
                  value={genderFilter || '__all__'}
                  onValueChange={(v) => {
                    setGenderFilter(v === '__all__' ? '' : v)
                    setPage(1)
                  }}
                >
                  <SelectTrigger className='h-8 w-28 text-xs'>
                    <SelectValue placeholder={t('users.genderFilter')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__all__'>
                      {t('users.genderFilter')}: {t('common.all')}
                    </SelectItem>
                    <SelectItem value='male'>{t('users.male')}</SelectItem>
                    <SelectItem value='female'>{t('users.female')}</SelectItem>
                    <SelectItem value='unknown'>
                      {t('users.unknown')}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={statusFilter || '__all__'}
                  onValueChange={(v) => {
                    setStatusFilter(v === '__all__' ? '' : v)
                    setPage(1)
                  }}
                >
                  <SelectTrigger className='h-8 w-28 text-xs'>
                    <SelectValue placeholder={t('users.statusFilter')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__all__'>
                      {t('users.statusFilter')}: {t('common.all')}
                    </SelectItem>
                    <SelectItem value='active'>{t('common.active')}</SelectItem>
                    <SelectItem value='disabled'>
                      {t('common.disabled')}
                    </SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={sourceFilter || '__all__'}
                  onValueChange={(v) => {
                    setSourceFilter(v === '__all__' ? '' : v)
                    setPage(1)
                  }}
                >
                  <SelectTrigger className='h-8 w-28 text-xs'>
                    <SelectValue placeholder={t('users.sourceFilter')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__all__'>
                      {t('users.sourceFilter')}: {t('common.all')}
                    </SelectItem>
                    <SelectItem value='local'>local</SelectItem>
                    <SelectItem value='sync'>sync</SelectItem>
                    <SelectItem value='sso'>sso</SelectItem>
                  </SelectContent>
                </Select>
                {canReadRoles && canReadBindings && (
                  <Select
                    value={roleFilter || '__all__'}
                    onValueChange={(v) => {
                      setRoleFilter(v === '__all__' ? '' : v)
                      setPage(1)
                    }}
                  >
                    <SelectTrigger className='h-8 w-36 text-xs'>
                      <SelectValue placeholder={t('users.roleFilter')} />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='__all__'>
                        {t('users.roleFilter')}: {t('common.all')}
                      </SelectItem>
                      {roles.map((r) => (
                        <SelectItem key={r.id} value={r.code}>
                          {r.name} ({r.code})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button
                  variant='ghost'
                  size='sm'
                  className='h-8 text-xs'
                  onClick={resetFilters}
                >
                  <RotateCcw className='size-3.5' /> {t('common.reset')}
                </Button>
              </div>
            }
            banner={
              selectedVisible.length > 0 ? (
                <BatchStatusBar
                  count={selectedVisible.length}
                  isPending={batchStatusMut.isPending}
                  onEnable={() => setBatchTarget('active')}
                  onDisable={() => setBatchTarget('disabled')}
                  onClear={() => setSelectedIds([])}
                />
              ) : undefined
            }
            pagination={{
              page,
              pageSize,
              total,
              pageSizeOptions: [10, 20, 50, 100],
              onPageChange: setPage,
              onPageSizeChange: setPageSize,
            }}
          >
            <table className='w-full min-w-[780px] border-separate border-spacing-0 text-xs'>
              <colgroup>
                <col className='w-9' />
                <col className='w-[9.5rem]' />
                <col className='w-[7.5rem]' />
                <col />
                <col className='w-[8.5rem]' />
                <col className='w-[6.5rem]' />
                <col className='w-16' />
                <col className='w-[9.5rem]' />
              </colgroup>
              <thead>
                <tr className='text-left text-muted-foreground'>
                  <th className='px-3 py-2.5 font-semibold'>
                    {canChangeStatus && (
                      <Checkbox
                        disabled={!editableStatusRows.length}
                        aria-label={t('users.selectAll')}
                        checked={allPageSelected}
                        onCheckedChange={toggleAllPage}
                      />
                    )}
                  </th>
                  <th className='px-3 py-2.5 font-semibold'>
                    {t('users.colUser')}
                  </th>
                  <th className='px-3 py-2.5 font-semibold'>
                    {t('users.colCodeUser')}
                  </th>
                  <th className='px-3 py-2.5 font-semibold'>
                    {t('users.colOrgTitle')}
                  </th>
                  <th className='px-3 py-2.5 font-semibold'>
                    {t('users.colContact')}
                  </th>
                  <th className='px-3 py-2.5 font-semibold'>
                    {t('users.colRoles')}
                  </th>
                  <th className='px-3 py-2.5 font-semibold'>
                    {t('users.colStatus')}
                  </th>
                  <th className='px-3 py-2.5 text-right font-semibold'>
                    {t('common.actions')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {usersError ? (
                  <tr>
                    <td colSpan={8} className='px-4 py-6'>
                      <QueryState
                        error={usersError}
                        isFetching={isFetching}
                        onRetry={() => void refetchUsers()}
                      />
                    </td>
                  </tr>
                ) : (usersPage?.items || []).length === 0 ? (
                  <tr>
                    <td colSpan={8} className='px-4 py-8'>
                      <QueryState
                        isEmpty
                        emptyText={t('common.noResults')}
                        emptyAction={
                          hasFilters ? (
                            <Button
                              type='button'
                              size='sm'
                              variant='outline'
                              onClick={resetFilters}
                            >
                              <RotateCcw className='size-3.5' />
                              {t('common.reset')}
                            </Button>
                          ) : canCreateAPI ? (
                            <Button
                              type='button'
                              size='sm'
                              onClick={() => setCreateOpen(true)}
                            >
                              <Plus className='size-3.5' />
                              {t('users.createBtn')}
                            </Button>
                          ) : undefined
                        }
                      />
                    </td>
                  </tr>
                ) : (
                  (usersPage?.items || []).map((u) => (
                    <tr
                      key={u.id}
                      data-flash={flashedIds.has(u.id) ? 'true' : undefined}
                      className='transition-colors hover:bg-muted/45'
                    >
                      <td className='border-b border-border px-3 py-2.5'>
                        {u.capabilities.change_status && (
                          <Checkbox
                            aria-label={t('users.selectRow', {
                              name: u.display_name,
                            })}
                            checked={selectedIds.includes(u.id)}
                            onCheckedChange={() => toggleRow(u.id)}
                          />
                        )}
                      </td>
                      <td className='border-b border-border px-3 py-2.5'>
                        <div className='flex items-center gap-2'>
                          <Avatar className='size-7 shrink-0 rounded-full border border-border'>
                            <AvatarImage src={u.avatar_url} alt='' />
                            <AvatarFallback className='bg-primary/10 text-[11px] font-semibold text-primary'>
                              {u.display_name.slice(0, 1)}
                            </AvatarFallback>
                          </Avatar>
                          <div className='min-w-0'>
                            <div
                              className='truncate font-medium text-foreground'
                              title={u.display_name}
                            >
                              {u.display_name}
                            </div>
                            <div className='text-[11px] text-muted-foreground'>
                              {t(`users.${u.gender || 'unknown'}`)}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className='border-b border-border px-3 py-2.5'>
                        <div
                          className='truncate font-mono text-xs font-medium'
                          title={u.code}
                        >
                          {u.code || '-'}
                        </div>
                        <div
                          className='truncate font-mono text-[11px] text-muted-foreground'
                          title={u.username}
                        >
                          @{u.username}
                        </div>
                      </td>
                      <td className='max-w-[240px] border-b border-border px-3 py-2.5'>
                        <div
                          className='truncate text-xs font-medium'
                          title={
                            u.primary_org_name &&
                            `${u.primary_org_name}${u.primary_org_code ? `(${u.primary_org_code})` : ''}`
                          }
                        >
                          {u.primary_org_name
                            ? `${u.primary_org_name}${u.primary_org_code ? `(${u.primary_org_code})` : ''}`
                            : '-'}
                        </div>
                        <div
                          className='truncate text-[11px] text-muted-foreground'
                          title={u.org_path_names}
                        >
                          {u.title || u.org_path_names || '-'}
                        </div>
                      </td>
                      <td className='border-b border-border px-3 py-2.5'>
                        <div className='font-mono text-xs tabular-nums'>
                          {u.phone || '-'}
                        </div>
                        <div className='truncate text-[11px] text-muted-foreground'>
                          {u.email || '-'}
                        </div>
                      </td>
                      <td className='border-b border-border px-3 py-2.5'>
                        <div className='flex flex-wrap gap-1'>
                          {(u.roles || []).map((r) => (
                            <Badge
                              key={r}
                              variant={
                                r === 'super_admin' ? 'default' : 'secondary'
                              }
                              className='text-[10px]'
                            >
                              {r}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className='border-b border-border px-3 py-2.5'>
                        <StatusBadge status={u.status} />
                      </td>
                      <td className='border-b border-border px-3 py-2 text-right'>
                        <RowActions
                          items={[
                            {
                              key: 'detail',
                              label: t('access.viewPersonnel'),
                              emphasis: true,
                              hidden: !canViewDetails,
                              onSelect: () => setDetailUser(u),
                            },
                            {
                              key: 'edit',
                              label: t('common.edit'),
                              hidden: !u.capabilities.update,
                              onSelect: () => {
                                setEditUser(u)
                                setEditContacts({})
                                setEditForm({
                                  code: u.code,
                                  display_name: u.display_name,
                                  gender: u.gender || 'unknown',
                                  title: u.title || '',
                                })
                              },
                            },
                            {
                              key: 'grants',
                              label: t('access.personnelGrants'),
                              icon: <Shield className='size-3.5' />,
                              overflow: true,
                              hidden: !canReadBindings,
                              onSelect: () => setRoleDialogUser(u),
                            },
                            {
                              key: 'transfer',
                              label: t('access.actions.transfer'),
                              icon: <MoveRight className='size-3.5' />,
                              overflow: true,
                              hidden: !(u.capabilities.transfer && canReadOrgs),
                              onSelect: () => {
                                setTransferUser(u)
                                setTransferOrg(null)
                              },
                            },
                            {
                              key: 'reset_pwd',
                              label: t('access.actions.resetPassword'),
                              icon: <KeyRound className='size-3.5' />,
                              overflow: true,
                              hidden: !u.capabilities.reset_password,
                              onSelect: () => {
                                setPwdDialogUser(u)
                                setNewPassword(generatePassword())
                              },
                            },
                            {
                              key: 'status',
                              label: t(
                                u.status === 'active'
                                  ? 'users.disableUser'
                                  : 'users.enableUser'
                              ),
                              icon:
                                u.status === 'active' ? (
                                  <UserX className='size-3.5' />
                                ) : (
                                  <UserCheck className='size-3.5' />
                                ),
                              overflow: true,
                              destructive: u.status === 'active',
                              hidden: !u.capabilities.change_status,
                              onSelect: () => setStatusTarget(u),
                            },
                          ]}
                        />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </DataTableShell>
        </SplitWorkspace>

        <UserCreateDrawer
          open={createOpen && canCreateAPI}
          onOpenChange={setCreateOpen}
          form={createForm}
          onChange={setCreateForm}
          positions={positions}
          createAccess={createAccess}
          isCheckingContext={createContext.isLoading}
          contextError={createContext.error}
          onRetryContext={() => void createContext.refetch()}
          canSubmit={canCreate}
          isPending={createMut.isPending}
          onSubmit={() => createMut.mutate()}
        />

        <UserEditDrawer
          user={editUser ? currentEditUser : null}
          form={editForm}
          contacts={editContacts}
          onFormChange={setEditForm}
          onContactChange={(field, value) =>
            setEditContacts((prev) => ({ ...prev, [field]: value }))
          }
          isPending={updateMut.isPending}
          onClose={() => setEditUser(null)}
          onSubmit={(u) => updateMut.mutate(u)}
        />

        {roleDialogUser && canReadBindings && (
          <DetailDrawer
            open
            onOpenChange={(open) => !open && setRoleDialogUser(null)}
            className='sm:max-w-2xl'
            title={t('users.assignRoleTitle', {
              name: roleDialogUser.display_name,
            })}
          >
            <BindingPanel userID={roleDialogUser.id} />
          </DetailDrawer>
        )}

        {detailUser && canViewDetails && (
          <PersonnelDetailDrawer
            id={detailUser.id}
            onClose={() => setDetailUser(null)}
          />
        )}

        {transferUser &&
          canReadOrgs &&
          pageItems.some(
            (u) => u.id === transferUser.id && u.capabilities.transfer
          ) && (
            <UserTransferDrawer
              user={transferUser}
              targetOrg={transferOrg}
              onTargetOrgChange={setTransferOrg}
              isPending={transferMut.isPending}
              onClose={() => setTransferUser(null)}
              onConfirm={() => transferMut.mutate(transferUser.id)}
            />
          )}

        <ResetPasswordDialog
          open={
            !!pwdDialogUser &&
            pageItems.some(
              (u) => u.id === pwdDialogUser.id && u.capabilities.reset_password
            )
          }
          userName={pwdDialogUser?.display_name || ''}
          password={newPassword}
          onPasswordChange={setNewPassword}
          isPending={resetPwdMut.isPending}
          onClose={() => setPwdDialogUser(null)}
          onConfirm={() => resetPwdMut.mutate()}
        />

        <ConfirmDialog
          open={
            !!statusTarget &&
            editableStatusRows.some((u) => u.id === statusTarget.id)
          }
          onOpenChange={(o) => !o && setStatusTarget(null)}
          title={
            statusTarget?.status === 'active'
              ? t('users.confirmDisableTitle')
              : t('users.confirmEnableTitle')
          }
          desc={
            statusTarget?.status === 'active'
              ? t('users.confirmDisableDesc', {
                  name: statusTarget?.display_name || '',
                })
              : t('users.confirmEnableDesc', {
                  name: statusTarget?.display_name || '',
                })
          }
          confirmText={
            statusTarget?.status === 'active'
              ? t('users.disableUser')
              : t('users.enableUser')
          }
          destructive={statusTarget?.status === 'active'}
          isLoading={toggleStatusMut.isPending}
          handleConfirm={() =>
            statusTarget && toggleStatusMut.mutate(statusTarget)
          }
        />

        <ConfirmDialog
          open={!!batchTarget && selectedVisible.length > 0}
          onOpenChange={(o) => !o && setBatchTarget(null)}
          title={
            batchTarget === 'disabled'
              ? t('users.batchConfirmDisableTitle')
              : t('users.batchConfirmEnableTitle')
          }
          desc={t(
            batchTarget === 'disabled'
              ? 'users.batchConfirmDisableDesc'
              : 'users.batchConfirmEnableDesc',
            { count: selectedVisible.length }
          )}
          confirmText={
            batchTarget === 'disabled'
              ? t('users.batchDisable')
              : t('users.batchEnable')
          }
          destructive={batchTarget === 'disabled'}
          isLoading={batchStatusMut.isPending}
          handleConfirm={() =>
            batchTarget && batchStatusMut.mutate(batchTarget)
          }
        />

        <ConfirmDialog
          open={!!batchResult}
          onOpenChange={(o) => !o && setBatchResult(null)}
          title={t('users.batchResultTitle')}
          desc={t('users.batchResultDesc', {
            updated: batchResult?.updated ?? 0,
            skipped: batchResult?.skipped ?? 0,
          })}
          confirmText={t('common.close')}
          handleConfirm={() => setBatchResult(null)}
        />
      </Main>
    </>
  )
}
