import { useMemo, useState } from 'react'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  Building2,
  ChevronDown,
  ChevronRight,
  Edit,
  Plus,
  Search,
  Trash2,
  Users as UsersIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { flattenOrgTree, type OrgTreeNode } from '@/lib/org-tree'
import { cn } from '@/lib/utils'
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Can } from '@/components/can'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { TopBarActions } from '@/components/top-bar-actions'
import {
  DataTableShell,
  PageHeader,
  SplitWorkspace,
} from '@/components/workspace'
import {
  OrgCreateDrawer,
  OrgEditDrawer,
  PositionDialog,
} from '@/features/orgs/org-dialogs'
import { OrgPositionsTab } from '@/features/orgs/org-positions-tab'
import {
  filterOrgTreeNodes,
  ORG_TYPES,
  type DeptMember,
  type OrgCreateFormState,
  type OrgEditFormState,
  type Position,
  type PositionFormState,
} from '@/features/orgs/org-types'

export const Route = createFileRoute('/_authenticated/orgs')({
  component: OrgsPage,
})

function OrgsPage() {
  const { t } = useI18n()
  const { hasPermission: can } = useAuthStore((state) => state.auth)
  const canSeePositions =
    can('ui:orgs:positions') && can('api:org.position.list')
  const qc = useQueryClient()

  const [treeSearch, setTreeSearch] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})
  const [selectedOrgId, setSelectedOrgId] = useState<string>('')
  const [memberPage, setMemberPage] = useState(1)
  const [memberPageSize, setMemberPageSize] = useState(10)

  const [createOrgOpen, setCreateOrgOpen] = useState(false)
  const [orgForm, setOrgForm] = useState<OrgCreateFormState>({
    parent_id: null,
    code: '',
    name: '',
    org_type: 'department',
    description: '',
    leader_id: null,
  })

  const [editOrgOpen, setEditOrgOpen] = useState(false)
  const [editOrgForm, setEditOrgForm] = useState<OrgEditFormState>({
    name: '',
    org_type: 'department',
    description: '',
    leader_id: null,
    parent_id: null,
  })

  const [posDialogOpen, setPosDialogOpen] = useState(false)
  const [editingPos, setEditingPos] = useState<Position | null>(null)
  const [posForm, setPosForm] = useState<PositionFormState>({
    code: '',
    name: '',
    description: '',
  })
  const [deleteOrgTarget, setDeleteOrgTarget] = useState<OrgTreeNode | null>(
    null
  )
  const [deletePosTarget, setDeletePosTarget] = useState<Position | null>(null)

  const {
    data: tree = [],
    isLoading: treeLoading,
    isFetching: treeFetching,
    error: treeError,
    refetch: refetchTree,
  } = useQuery({
    queryKey: ['orgs-tree'],
    queryFn: () => apiGet<OrgTreeNode[]>('/api/v1/orgs/tree'),
  })

  const {
    data: positions = [],
    isLoading: posLoading,
    isFetching: posFetching,
    error: posError,
    refetch: refetchPositions,
  } = useQuery({
    queryKey: ['positions'],
    enabled: canSeePositions,
    queryFn: () => apiGet<Position[]>('/api/v1/positions'),
  })

  const flat = useMemo(() => flattenOrgTree(tree), [tree])
  const selectedOrg = useMemo(
    () => flat.find((o) => o.id === selectedOrgId) || tree[0] || null,
    [flat, selectedOrgId, tree]
  )

  const {
    data: membersPage,
    isLoading: membersLoading,
    isFetching: membersFetching,
    error: membersError,
    refetch: refetchMembers,
  } = useQuery({
    queryKey: ['org-members', selectedOrg?.id, memberPage, memberPageSize],
    queryFn: () =>
      apiGet<{ items: DeptMember[]; total: number }>('/api/v1/users', {
        org_id: selectedOrg!.id,
        include_children: 'false',
        page: memberPage,
        page_size: memberPageSize,
      }),
    enabled: !!selectedOrg?.id && can('api:org.user.list'),
    placeholderData: keepPreviousData,
  })

  const visibleTree = useMemo(
    () => filterOrgTreeNodes(tree, treeSearch.trim()),
    [tree, treeSearch]
  )

  const isExpanded = (n: OrgTreeNode) => {
    if (treeSearch.trim() !== '') return true
    if (n.id in expanded) return expanded[n.id]
    return n.depth < 2
  }

  const createOrgMut = useMutation({
    mutationFn: () =>
      apiPost('/api/v1/orgs', {
        parent_id: orgForm.parent_id || null,
        code: orgForm.code,
        name: orgForm.name,
        org_type: orgForm.org_type,
        description: orgForm.description,
        leader_id: orgForm.leader_id || null,
      }),
    onSuccess: () => {
      toast.success(t('common.save'))
      setCreateOrgOpen(false)
      void qc.invalidateQueries({ queryKey: ['orgs-tree'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const updateOrgMut = useMutation({
    mutationFn: () =>
      apiPut(`/api/v1/orgs/${selectedOrg!.id}`, {
        name: editOrgForm.name,
        org_type: editOrgForm.org_type,
        description: editOrgForm.description,
        leader_id: editOrgForm.leader_id || '',
        clear_leader: !editOrgForm.leader_id,
        parent_id: editOrgForm.parent_id,
        move_root: !editOrgForm.parent_id,
      }),
    onSuccess: () => {
      toast.success(t('common.save'))
      setEditOrgOpen(false)
      void qc.invalidateQueries({ queryKey: ['orgs-tree'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteOrgMut = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/orgs/${id}`),
    onSuccess: () => {
      toast.success(t('common.delete'))
      setDeleteOrgTarget(null)
      setSelectedOrgId('')
      void qc.invalidateQueries({ queryKey: ['orgs-tree'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const savePosMut = useMutation({
    mutationFn: () =>
      editingPos
        ? apiPut(`/api/v1/positions/${editingPos.id}`, {
            name: posForm.name,
            description: posForm.description,
          })
        : apiPost('/api/v1/positions', posForm),
    onSuccess: () => {
      toast.success(t('common.save'))
      setPosDialogOpen(false)
      setEditingPos(null)
      void qc.invalidateQueries({ queryKey: ['positions'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deletePosMut = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/positions/${id}`),
    onSuccess: () => {
      toast.success(t('common.delete'))
      setDeletePosTarget(null)
      void qc.invalidateQueries({ queryKey: ['positions'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const renderTree = (nodes: OrgTreeNode[]) =>
    nodes.map((n) => {
      const hasKids = !!n.children?.length
      const openNode = isExpanded(n)
      const isSel = selectedOrg?.id === n.id
      return (
        <div key={n.id}>
          <div
            className={cn(
              'flex items-center gap-1 rounded py-0.5 pe-2 text-xs hover:bg-accent',
              isSel && 'bg-primary/10 font-medium text-primary'
            )}
            style={{ paddingLeft: `${n.depth * 14 + 6}px` }}
          >
            <button
              type='button'
              aria-expanded={hasKids ? openNode : undefined}
              aria-label={n.name}
              disabled={!hasKids}
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                !hasKids && 'invisible'
              )}
              onClick={() =>
                setExpanded((p) => ({ ...p, [n.id]: !openNode }))
              }
            >
              {openNode ? (
                <ChevronDown className='h-3.5 w-3.5' aria-hidden='true' />
              ) : (
                <ChevronRight className='h-3.5 w-3.5' aria-hidden='true' />
              )}
            </button>
            <button
              type='button'
              className='flex min-w-0 flex-1 items-center gap-1.5 rounded py-1 text-start focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
              onClick={() => {
                setSelectedOrgId(n.id)
                setMemberPage(1)
              }}
            >
              <span className='min-w-0 flex-1 truncate'>
                {t('common.orgNameCode', { name: n.name, code: n.code })}
              </span>
              <Badge
                variant='outline'
                className='shrink-0 px-1 py-0 font-mono text-[10px] tabular-nums'
              >
                {n.total_user_count ?? '—'}
              </Badge>
            </button>
          </div>
          {hasKids && openNode && renderTree(n.children!)}
        </div>
      )
    })

  const openCreateChild = (parent: OrgTreeNode) => {
    setOrgForm({
      parent_id: parent.id,
      code: '',
      name: '',
      org_type: ORG_TYPES[Math.min(parent.depth + 1, ORG_TYPES.length - 1)],
      description: '',
      leader_id: null,
    })
    setCreateOrgOpen(true)
  }

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main fixed className='gap-3 py-3 sm:py-3.5'>
        <PageHeader title={t('orgs.title')} description={t('orgs.subtitle')} />

        <Tabs defaultValue='tree' className='flex min-h-0 flex-1 flex-col gap-3'>
          <TabsList className='w-fit shrink-0'>
            <TabsTrigger value='tree'>{t('orgs.tabTree')}</TabsTrigger>
            {canSeePositions && (
              <TabsTrigger value='positions' className='tabular-nums'>
                {t('orgs.tabPositions')} ({positions.length})
              </TabsTrigger>
            )}
          </TabsList>

          <TabsContent
            value='tree'
            className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
          >
            <SplitWorkspace
              className='lg:grid-cols-[18.5rem_minmax(0,1fr)] xl:grid-cols-[19.5rem_minmax(0,1fr)]'
              aside={
                <>
                  <div className='shrink-0 space-y-2 border-b border-border p-3'>
                    <div className='flex items-center justify-between gap-2'>
                      <span className='text-xs font-semibold text-foreground tabular-nums'>
                        {t('orgs.treeTitle')} ({flat.length})
                      </span>
                      <Can perm='ui:orgs:manage'>
                        <Can perm='api:org.organization.create'>
                          <Button
                            size='sm'
                            variant='outline'
                            className='h-7 px-2 text-xs'
                            onClick={() => {
                              setOrgForm({
                                parent_id: null,
                                code: '',
                                name: '',
                                org_type: 'group',
                                description: '',
                                leader_id: null,
                              })
                              setCreateOrgOpen(true)
                            }}
                          >
                            <Plus className='mr-1 h-3.5 w-3.5' />{' '}
                            {t('orgs.createRootOrg')}
                          </Button>
                        </Can>
                      </Can>
                    </div>
                    <div className='relative'>
                      <Search className='absolute top-2 left-2.5 h-3.5 w-3.5 text-muted-foreground' />
                      <Input
                        placeholder={t('common.searchOrg')}
                        className='h-8 pl-8 text-xs'
                        value={treeSearch}
                        onChange={(e) => setTreeSearch(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className='min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-2'>
                    <QueryState
                      isLoading={treeLoading}
                      isFetching={treeFetching}
                      error={treeError}
                      isEmpty={visibleTree.length === 0}
                      emptyText={t('common.noResults')}
                      onRetry={() => void refetchTree()}
                      skeleton={
                        <div className='space-y-1.5 py-1'>
                          <Skeleton className='h-7 w-full' />
                          <Skeleton className='h-7 w-5/6' />
                          <Skeleton className='h-7 w-4/5' />
                          <Skeleton className='h-7 w-3/4' />
                        </div>
                      }
                    >
                      {renderTree(visibleTree)}
                    </QueryState>
                  </div>
                </>
              }
            >
              <div className='flex min-h-0 flex-1 flex-col gap-3 overflow-hidden'>
                {!selectedOrg ? (
                  <Card>
                    <CardContent className='py-12 text-center text-sm text-muted-foreground'>
                      {t('orgs.selectPrompt')}
                    </CardContent>
                  </Card>
                ) : (
                  <>
                    <Card className='shrink-0'>
                      <CardHeader>
                        <div className='flex flex-wrap items-start justify-between gap-2'>
                          <div className='min-w-0'>
                            <div className='flex flex-wrap items-center gap-2'>
                              <Building2 className='h-5 w-5 shrink-0 text-primary' />
                              <CardTitle className='truncate text-lg'>
                                {t('common.orgNameCode', {
                                  name: selectedOrg.name,
                                  code: selectedOrg.code,
                                })}
                              </CardTitle>
                              <Badge variant='outline'>
                                {t(
                                  `orgs.types.${selectedOrg.org_type || 'department'}`
                                )}
                              </Badge>
                            </div>
                            <CardDescription className='mt-1'>
                              {selectedOrg.description || '-'}
                            </CardDescription>
                          </div>
                          <Can perm='ui:orgs:manage'>
                            <div className='flex flex-wrap gap-1.5'>
                              <Can perm='api:org.organization.create'>
                                <Button
                                  size='sm'
                                  variant='outline'
                                  onClick={() => openCreateChild(selectedOrg)}
                                >
                                  <Plus className='mr-1 h-3.5 w-3.5' />{' '}
                                  {t('orgs.createChildOrg')}
                                </Button>
                              </Can>
                              <Can perm='api:org.organization.update'>
                                <Button
                                  size='sm'
                                  variant='outline'
                                  onClick={() => {
                                    setEditOrgForm({
                                      name: selectedOrg.name,
                                      org_type:
                                        selectedOrg.org_type || 'department',
                                      description:
                                        selectedOrg.description || '',
                                      leader_id: selectedOrg.leader_id || null,
                                      parent_id: selectedOrg.parent_id || null,
                                    })
                                    setEditOrgOpen(true)
                                  }}
                                >
                                  <Edit className='mr-1 h-3.5 w-3.5' />{' '}
                                  {t('common.edit')}
                                </Button>
                              </Can>
                              <Can perm='api:org.organization.delete'>
                                <Button
                                  size='icon'
                                  variant='ghost'
                                  className='size-8'
                                  aria-label={t('orgs.deleteOrg')}
                                  onClick={() =>
                                    setDeleteOrgTarget(selectedOrg)
                                  }
                                >
                                  <Trash2 className='h-4 w-4 text-destructive' />
                                </Button>
                              </Can>
                            </div>
                          </Can>
                        </div>
                      </CardHeader>
                      <CardContent className='grid grid-cols-2 gap-2.5 text-sm sm:grid-cols-4'>
                        <div className='rounded border border-border p-2.5'>
                          <div className='text-xs text-muted-foreground'>
                            {t('orgs.depthLevel')}
                          </div>
                          <div className='mt-0.5 font-mono font-semibold tabular-nums'>
                            L{selectedOrg.depth}
                          </div>
                        </div>
                        <div className='rounded border border-border p-2.5'>
                          <div className='text-xs text-muted-foreground'>
                            {t('orgs.directUsers')}
                          </div>
                          <div className='mt-0.5 font-mono font-semibold tabular-nums'>
                            {selectedOrg.direct_user_count ?? '—'}
                          </div>
                        </div>
                        <div className='rounded border border-border p-2.5'>
                          <div className='text-xs text-muted-foreground'>
                            {t('orgs.totalUsers')}
                          </div>
                          <div className='mt-0.5 font-mono font-semibold tabular-nums'>
                            {selectedOrg.total_user_count ?? '—'}
                          </div>
                        </div>
                        <div className='rounded border border-border p-2.5'>
                          <div className='text-xs text-muted-foreground'>
                            {t('orgs.leader')}
                          </div>
                          <div className='mt-0.5 truncate font-medium'>
                            {selectedOrg.leader_name
                              ? `${selectedOrg.leader_name} (${selectedOrg.leader_code})`
                              : '-'}
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    <Tabs
                      defaultValue='members'
                      className='flex min-h-0 flex-1 flex-col gap-2.5'
                    >
                      <TabsList className='w-fit shrink-0'>
                        <TabsTrigger value='members' className='tabular-nums'>
                          <UsersIcon className='mr-1.5 h-3.5 w-3.5' />{' '}
                          {t('orgs.membersTab')} (
                          {membersPage?.total ?? selectedOrg.direct_user_count})
                        </TabsTrigger>
                        <TabsTrigger value='children' className='tabular-nums'>
                          {t('orgs.subOrgsTab')} (
                          {selectedOrg.children?.length ?? 0})
                        </TabsTrigger>
                      </TabsList>

                      <TabsContent
                        value='members'
                        className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
                      >
                        <DataTableShell
                          isLoading={membersLoading}
                          isFetching={membersFetching}
                          skeletonRows={5}
                          skeletonColumns={4}
                          pagination={{
                            page: memberPage,
                            pageSize: memberPageSize,
                            total: membersPage?.total ?? 0,
                            pageSizeOptions: [10, 20, 50],
                            onPageChange: setMemberPage,
                            onPageSizeChange: setMemberPageSize,
                          }}
                        >
                          <table className='w-full border-separate border-spacing-0 text-xs'>
                            <thead>
                              <tr className='text-left text-muted-foreground'>
                                <th className='px-3 py-2.5 font-semibold'>
                                  {t('users.colUser')}
                                </th>
                                <th className='px-3 py-2.5 font-semibold'>
                                  {t('users.colCodeUser')}
                                </th>
                                <th className='px-3 py-2.5 font-semibold'>
                                  {t('users.colContact')}
                                </th>
                                <th className='px-3 py-2.5 text-right font-semibold'>
                                  {t('users.colStatus')}
                                </th>
                              </tr>
                            </thead>
                            <tbody>
                              {membersError ? (
                                <tr>
                                  <td colSpan={4} className='px-4 py-6'>
                                    <QueryState
                                      error={membersError}
                                      isFetching={membersFetching}
                                      onRetry={() => void refetchMembers()}
                                    />
                                  </td>
                                </tr>
                              ) : (membersPage?.items || []).length === 0 ? (
                                <tr>
                                  <td colSpan={4} className='px-4 py-8'>
                                    <QueryState
                                      isEmpty
                                      emptyText={t('common.noResults')}
                                    />
                                  </td>
                                </tr>
                              ) : (
                                (membersPage?.items || []).map((m) => (
                                  <tr
                                    key={m.id}
                                    className='transition-colors hover:bg-muted/45'
                                  >
                                    <td className='border-b border-border px-3 py-2'>
                                      <div className='flex items-center gap-2.5'>
                                        <Avatar className='h-7 w-7 shrink-0 rounded-md'>
                                          <AvatarImage src={m.avatar_url} />
                                          <AvatarFallback>
                                            {m.display_name.slice(0, 1)}
                                          </AvatarFallback>
                                        </Avatar>
                                        <div className='min-w-0'>
                                          <div className='truncate font-medium'>
                                            {m.display_name}
                                          </div>
                                          <div className='truncate text-muted-foreground'>
                                            {m.title || `@${m.username}`}
                                          </div>
                                        </div>
                                      </div>
                                    </td>
                                    <td className='border-b border-border px-3 py-2 font-mono text-muted-foreground'>
                                      {m.code}
                                    </td>
                                    <td className='border-b border-border px-3 py-2 font-mono text-muted-foreground tabular-nums'>
                                      {m.phone || '-'}
                                    </td>
                                    <td className='border-b border-border px-3 py-2 text-right'>
                                      <StatusBadge status={m.status} />
                                    </td>
                                  </tr>
                                ))
                              )}
                            </tbody>
                          </table>
                        </DataTableShell>
                      </TabsContent>

                      <TabsContent
                        value='children'
                        className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
                      >
                        <Card className='flex min-h-0 flex-1 flex-col overflow-hidden'>
                          <CardContent className='min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain pt-4'>
                            {(selectedOrg.children || []).length === 0 ? (
                              <QueryState
                                isEmpty
                                emptyText={t('common.noResults')}
                                emptyAction={
                                  can('ui:orgs:manage') &&
                                  can('api:org.organization.create') ? (
                                    <Button
                                      type='button'
                                      size='sm'
                                      variant='outline'
                                      onClick={() =>
                                        openCreateChild(selectedOrg)
                                      }
                                    >
                                      <Plus className='size-3.5' />
                                      {t('orgs.createChildOrg')}
                                    </Button>
                                  ) : undefined
                                }
                              />
                            ) : (
                              (selectedOrg.children || []).map((ch) => (
                                <button
                                  key={ch.id}
                                  type='button'
                                  onClick={() => {
                                    setSelectedOrgId(ch.id)
                                    setMemberPage(1)
                                  }}
                                  className='flex w-full items-center justify-between rounded border border-border px-3 py-2 text-left text-xs transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                                >
                                  <span className='min-w-0 truncate font-medium'>
                                    {t('common.orgNameCode', {
                                      name: ch.name,
                                      code: ch.code,
                                    })}
                                  </span>
                                  <Badge
                                    variant='outline'
                                    className='shrink-0 tabular-nums'
                                  >
                                    {ch.total_user_count ?? '—'}
                                  </Badge>
                                </button>
                              ))
                            )}
                          </CardContent>
                        </Card>
                      </TabsContent>
                    </Tabs>
                  </>
                )}
              </div>
            </SplitWorkspace>
          </TabsContent>

          {canSeePositions && (
            <TabsContent
              value='positions'
              className='mt-0 flex min-h-0 flex-1 flex-col overflow-hidden'
            >
              <OrgPositionsTab
                positions={positions}
                isLoading={posLoading}
                isFetching={posFetching}
                error={posError}
                onRetry={() => void refetchPositions()}
                canCreate={
                  can('ui:orgs:manage_positions') &&
                  can('api:org.position.create')
                }
                onCreate={() => {
                  setEditingPos(null)
                  setPosForm({ code: '', name: '', description: '' })
                  setPosDialogOpen(true)
                }}
                onEdit={(p) => {
                  setEditingPos(p)
                  setPosForm({
                    code: p.code,
                    name: p.name,
                    description: p.description,
                  })
                  setPosDialogOpen(true)
                }}
                onDelete={setDeletePosTarget}
              />
            </TabsContent>
          )}
        </Tabs>

        <OrgCreateDrawer
          open={createOrgOpen}
          onOpenChange={setCreateOrgOpen}
          form={orgForm}
          onChange={setOrgForm}
          isPending={createOrgMut.isPending}
          onSubmit={() => createOrgMut.mutate()}
        />

        <OrgEditDrawer
          open={editOrgOpen}
          onOpenChange={setEditOrgOpen}
          form={editOrgForm}
          leaderName={selectedOrg?.leader_name}
          onChange={setEditOrgForm}
          isPending={updateOrgMut.isPending}
          onSubmit={() => updateOrgMut.mutate()}
        />

        <PositionDialog
          open={posDialogOpen}
          onOpenChange={setPosDialogOpen}
          editingPos={editingPos}
          form={posForm}
          onChange={setPosForm}
          isPending={savePosMut.isPending}
          onSubmit={() => savePosMut.mutate()}
        />

        <ConfirmDialog
          open={!!deleteOrgTarget}
          onOpenChange={(o) => !o && setDeleteOrgTarget(null)}
          title={t('orgs.confirmDeleteOrgTitle')}
          desc={t('orgs.confirmDeleteOrgDesc', {
            name: deleteOrgTarget
              ? `[${deleteOrgTarget.code}] ${deleteOrgTarget.name}`
              : '',
            count: deleteOrgTarget?.total_user_count ?? '—',
          })}
          confirmText={t('common.delete')}
          destructive
          isLoading={deleteOrgMut.isPending}
          handleConfirm={() =>
            deleteOrgTarget && deleteOrgMut.mutate(deleteOrgTarget.id)
          }
        />

        <ConfirmDialog
          open={!!deletePosTarget}
          onOpenChange={(o) => !o && setDeletePosTarget(null)}
          title={t('orgs.confirmDeletePosTitle')}
          desc={t('common.dangerConfirmDesc', {
            name: deletePosTarget
              ? `${deletePosTarget.name} (${deletePosTarget.code})`
              : '',
          })}
          confirmText={t('common.delete')}
          destructive
          isLoading={deletePosMut.isPending}
          handleConfirm={() =>
            deletePosTarget && deletePosMut.mutate(deletePosTarget.id)
          }
        />
      </Main>
    </>
  )
}
