import { useMemo, useRef, useState } from 'react'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  Boxes,
  Database,
  HardDrive,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { OrgTreeSelect } from '@/components/pickers/org-tree-select'
import { QueryState } from '@/components/query-state'
import { TopBarActions } from '@/components/top-bar-actions'
import { DataTableShell, PageHeader, RowActions } from '@/components/workspace'
import {
  RecordFormDrawer,
  type DynRecord,
} from '@/features/data/record-form-drawer'
import type { FieldDef, ModelDef } from '@/features/models/model-types'

export const Route = createFileRoute('/_authenticated/data')({
  component: DynamicDataWorkspace,
})

function DynamicDataWorkspace() {
  const { t, locale } = useI18n()
  const qc = useQueryClient()
  const navigate = useNavigate()
  const userId = useAuthStore((s) => s.auth.user?.id)
  const revision = useAuthStore((s) => s.auth.revision)
  const canOpenStudio = useAuthStore((s) =>
    s.auth.pageAccess.includes('models')
  )

  const models = useQuery({
    queryKey: ['ledger-models', userId, revision],
    queryFn: () => apiGet<ModelDef[]>('/api/v1/dyn/_models'),
  })
  const publishedModels = models.data ?? []

  const urlModel =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search).get('model') || ''
      : ''

  const [modelNameState, setModelName] = useState(urlModel)
  const activeModel =
    publishedModels.find((m) => m.name === modelNameState) ?? publishedModels[0]
  const modelName = activeModel?.name ?? ''
  const endpointPrefix = activeModel?.id
    ? `api:dyn.${modelName}.${activeModel.id}`
    : ''
  const canCreate = useAuthStore((s) =>
    s.auth.hasPermission(`${endpointPrefix}.create`)
  )
  const canUpdate = useAuthStore((s) =>
    s.auth.hasPermission(`${endpointPrefix}.update`)
  )
  const canDelete = useAuthStore((s) =>
    s.auth.hasPermission(`${endpointPrefix}.delete`)
  )
  const canManageRows = canUpdate || canDelete
  const [keyword, setKeyword] = useState('')
  const debouncedKeyword = useDebouncedValue(keyword.trim(), 300)
  const [orgFilter, setOrgFilter] = useState('')
  const [enumFilterVal, setEnumFilterVal] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(15)

  const [sheetOpen, setSheetOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<DynRecord | null>(null)
  const [deletingRecord, setDeletingRecord] = useState<DynRecord | null>(null)
  const [formOrgId, setFormOrgId] = useState('')
  const [formData, setFormData] = useState<Record<string, unknown>>({})
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [flashedId, setFlashedId] = useState<string | null>(null)
  const flashTimerRef = useRef<number | null>(null)

  const triggerFlash = (id?: string) => {
    if (!id) return
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current)
    setFlashedId(id)
    flashTimerRef.current = window.setTimeout(() => {
      setFlashedId(null)
      flashTimerRef.current = null
    }, 950)
  }

  const firstEnumField = useMemo(
    () => activeModel?.fields.find((f) => f.type === 'enum') || null,
    [activeModel]
  )
  const enumFieldName = firstEnumField?.name ?? ''

  const queryParams = useMemo(() => {
    const p: Record<string, string | number> = { page, page_size: pageSize }
    if (debouncedKeyword) p.keyword = debouncedKeyword
    if (orgFilter) p.org_id = orgFilter
    if (enumFieldName && enumFilterVal) {
      p[`f_${enumFieldName}`] = enumFilterVal
    }
    return p
  }, [page, pageSize, debouncedKeyword, orgFilter, enumFieldName, enumFilterVal])

  const records = useQuery({
    queryKey: [
      'dyn-records',
      modelName,
      activeModel?.id,
      userId,
      revision,
      queryParams,
    ],
    queryFn: () =>
      apiGet<{ model: ModelDef; items: DynRecord[]; total: number }>(
        `/api/v1/dyn/${modelName}`,
        queryParams
      ),
    enabled: !!modelName,
    placeholderData: keepPreviousData,
  })
  const { data: listResp, isLoading } = records

  const visibleFields = useMemo(() => {
    const fields = activeModel?.fields || listResp?.model?.fields || []
    const flagged = fields.filter((f) => f.show_in_list)
    return flagged.length > 0 ? flagged : fields.slice(0, 6)
  }, [activeModel, listResp])
  const tableColumns = visibleFields.length + 3 + Number(canManageRows)

  const createMut = useMutation({
    mutationFn: () =>
      apiPost<DynRecord>(`/api/v1/dyn/${modelName}`, {
        org_id: formOrgId || null,
        data: formData,
      }),
    onSuccess: (created) => {
      toast.success(t('dynData.recordCreated'))
      setSheetOpen(false)
      triggerFlash(created?.id)
      void qc.invalidateQueries({ queryKey: ['dyn-records', modelName] })
      void qc.invalidateQueries({ queryKey: ['meta-models'] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const updateMut = useMutation({
    mutationFn: () =>
      apiPut<DynRecord>(`/api/v1/dyn/${modelName}/${editingRecord?.id}`, {
        org_id: formOrgId || '',
        data: formData,
      }),
    onSuccess: (updated) => {
      toast.success(t('dynData.recordUpdated'))
      setSheetOpen(false)
      triggerFlash(updated?.id ?? editingRecord?.id)
      void qc.invalidateQueries({ queryKey: ['dyn-records', modelName] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/dyn/${modelName}/${id}`),
    onSuccess: () => {
      toast.success(t('dynData.recordDeleted'))
      setDeletingRecord(null)
      void qc.invalidateQueries({ queryKey: ['dyn-records', modelName] })
      void qc.invalidateQueries({ queryKey: ['meta-models'] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const isSaving = createMut.isPending || updateMut.isPending
  const hasFilters = Boolean(keyword.trim() || orgFilter || enumFilterVal)
  const resetFilters = () => {
    setKeyword('')
    setOrgFilter('')
    setEnumFilterVal('')
    setPage(1)
  }

  const openCreate = () => {
    setEditingRecord(null)
    setFormOrgId('')
    setFieldErrors({})
    const init: Record<string, unknown> = {}
    for (const f of activeModel?.fields || []) {
      if (f.type === 'boolean') init[f.name] = false
    }
    setFormData(init)
    setSheetOpen(true)
  }

  const openEdit = (rec: DynRecord) => {
    setEditingRecord(rec)
    setFormOrgId(rec.org_id || '')
    setFieldErrors({})
    setFormData({ ...rec.data })
    setSheetOpen(true)
  }

  const items = listResp?.items || []
  const total = listResp?.total || 0
  const fieldLabel = (f: FieldDef) =>
    locale === 'en-US' && f.label_en ? f.label_en : f.label

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main fixed className='gap-3 py-3 sm:py-3.5'>
        <PageHeader
          title={t('dynData.title')}
          description={t('dynData.subtitle')}
          actions={
            <>
              {canOpenStudio && (
                <Button
                  size='sm'
                  variant='outline'
                  onClick={() => navigate({ to: '/models' })}
                >
                  <Boxes className='size-3.5' />
                  {t('dynData.goStudio')}
                </Button>
              )}
              {canCreate && (
                <Button size='sm' onClick={openCreate}>
                  <Plus className='size-3.5' />
                  {t('dynData.createRecord')}
                </Button>
              )}
            </>
          }
        />

        {models.isLoading || models.error ? (
          <QueryState
            isLoading={models.isLoading}
            isFetching={models.isFetching}
            error={models.error}
            onRetry={() => void models.refetch()}
            skeleton={
              <div className='space-y-3'>
                <div className='flex gap-2'>
                  <Skeleton className='h-8 w-28' />
                  <Skeleton className='h-8 w-28' />
                </div>
                <Skeleton className='h-64 w-full rounded-lg' />
              </div>
            }
          />
        ) : publishedModels.length === 0 ? (
          <Card>
            <CardContent className='flex flex-col items-center justify-center gap-3 py-12 text-center'>
              <p className='text-sm text-muted-foreground'>
                {t('dynData.noModels')}
              </p>
              {canOpenStudio ? (
                <Button
                  type='button'
                  size='sm'
                  onClick={() => void navigate({ to: '/models' })}
                >
                  <Boxes className='size-3.5' />
                  {t('dynData.goStudio')}
                </Button>
              ) : null}
            </CardContent>
          </Card>
        ) : (
          <>
            <Tabs
              value={modelName}
              onValueChange={(next) => {
                setModelName(next)
                setPage(1)
                setEnumFilterVal('')
              }}
              className='shrink-0'
            >
              <TabsList className='h-9 max-w-full justify-start overflow-x-auto'>
                {publishedModels.map((m) => {
                  const title =
                    locale === 'en-US' && m.display_name_en
                      ? m.display_name_en
                      : m.display_name
                  return (
                    <TabsTrigger
                      key={m.name}
                      value={m.name}
                      className='shrink-0 gap-1.5 text-xs'
                    >
                      {m.storage_strategy === 'table' ? (
                        <HardDrive className='size-3.5' aria-hidden='true' />
                      ) : (
                        <Database className='size-3.5' aria-hidden='true' />
                      )}
                      <span>{title}</span>
                    </TabsTrigger>
                  )
                })}
              </TabsList>
            </Tabs>

            <DataTableShell
              isLoading={isLoading}
              isFetching={records.isFetching}
              skeletonColumns={tableColumns}
              toolbar={
                <div className='flex w-full flex-wrap items-center gap-2'>
                  <div className='relative min-w-52 flex-1'>
                    <Search className='absolute top-2 left-2.5 size-3.5 text-muted-foreground' />
                    <Input
                      value={keyword}
                      onChange={(e) => {
                        setKeyword(e.target.value)
                        setPage(1)
                      }}
                      placeholder={t('dynData.keywordPlaceholder')}
                      className='h-8 ps-8 text-xs'
                    />
                  </div>
                  <div className='w-52'>
                    <OrgTreeSelect
                      className='[&_button]:h-8 [&_button]:text-xs'
                      value={orgFilter}
                      onChange={(v) => {
                        setOrgFilter(v || '')
                        setPage(1)
                      }}
                      placeholder={t('dynData.allOrgs')}
                    />
                  </div>
                  {firstEnumField && (
                    <Select
                      value={enumFilterVal || '__all__'}
                      onValueChange={(v) => {
                        setEnumFilterVal(v === '__all__' ? '' : v)
                        setPage(1)
                      }}
                    >
                      <SelectTrigger className='h-8 w-40 text-xs'>
                        <SelectValue placeholder={fieldLabel(firstEnumField)} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='__all__'>
                          {t('common.all')} ({fieldLabel(firstEnumField)})
                        </SelectItem>
                        {(firstEnumField.enum_values || []).map((ev) => (
                          <SelectItem key={ev} value={ev}>
                            {ev}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  {hasFilters ? (
                    <Button
                      type='button'
                      variant='ghost'
                      size='sm'
                      className='h-8 text-xs'
                      onClick={resetFilters}
                    >
                      <RotateCcw className='size-3.5' />
                      {t('common.reset')}
                    </Button>
                  ) : null}
                </div>
              }
              pagination={{
                page,
                pageSize,
                total,
                pageSizeOptions: [15, 30, 50],
                onPageChange: setPage,
                onPageSizeChange: setPageSize,
              }}
            >
              <table className='w-full border-separate border-spacing-0 text-xs'>
                <thead>
                  <tr className='text-left text-muted-foreground'>
                    {visibleFields.map((f) => (
                      <th
                        key={f.name}
                        className='px-3.5 py-2.5 font-semibold whitespace-nowrap'
                      >
                        {fieldLabel(f)}
                      </th>
                    ))}
                    <th className='px-3.5 py-2.5 font-semibold whitespace-nowrap'>
                      {t('dynData.orgCol')}
                    </th>
                    <th className='px-3.5 py-2.5 font-semibold whitespace-nowrap'>
                      {t('dynData.ownerCol')}
                    </th>
                    <th className='px-3.5 py-2.5 font-semibold whitespace-nowrap'>
                      {t('dynData.updatedCol')}
                    </th>
                    {canManageRows && (
                      <th className='px-3.5 py-2.5 text-right font-semibold whitespace-nowrap'>
                        {t('common.actions')}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody className='divide-y divide-border'>
                  {records.error ? (
                    <tr>
                      <td colSpan={tableColumns} className='px-3.5 py-6'>
                        <QueryState
                          error={records.error}
                          isFetching={records.isFetching}
                          onRetry={() => void records.refetch()}
                        />
                      </td>
                    </tr>
                  ) : items.length === 0 ? (
                    <tr>
                      <td colSpan={tableColumns} className='px-3.5 py-8'>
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
                            ) : canCreate ? (
                              <Button
                                type='button'
                                size='sm'
                                onClick={openCreate}
                              >
                                <Plus className='size-3.5' />
                                {t('dynData.createRecord')}
                              </Button>
                            ) : undefined
                          }
                        />
                      </td>
                    </tr>
                  ) : (
                    items.map((rec) => (
                      <tr
                        key={rec.id}
                        data-flash={flashedId === rec.id ? 'true' : undefined}
                        className='transition-colors hover:bg-muted/45'
                      >
                        {visibleFields.map((f) => {
                          const val = rec.data?.[f.name]
                          return (
                            <td
                              key={f.name}
                              className='border-b border-border px-3.5 py-2.5'
                            >
                              {f.type === 'boolean' ? (
                                <Badge
                                  variant={val ? 'default' : 'secondary'}
                                  className='text-[10px]'
                                >
                                  {val ? t('common.yes') : t('common.no')}
                                </Badge>
                              ) : f.type === 'enum' ? (
                                <Badge
                                  variant='outline'
                                  className='font-mono text-[11px]'
                                >
                                  {String(val ?? '—')}
                                </Badge>
                              ) : f.type === 'datetime' && val ? (
                                <span className='font-mono text-muted-foreground tabular-nums'>
                                  {String(val).slice(0, 10)}
                                </span>
                              ) : f.type === 'number' ? (
                                <span className='font-mono tabular-nums'>
                                  {val !== undefined &&
                                  val !== null &&
                                  val !== ''
                                    ? String(val)
                                    : '—'}
                                </span>
                              ) : (
                                <span>
                                  {val !== undefined &&
                                  val !== null &&
                                  val !== ''
                                    ? String(val)
                                    : '—'}
                                </span>
                              )}
                            </td>
                          )
                        })}
                        <td className='border-b border-border px-3.5 py-2.5 text-muted-foreground'>
                          {rec.org_name || '—'}
                        </td>
                        <td className='border-b border-border px-3.5 py-2.5 text-muted-foreground'>
                          {rec.owner_name || rec.owner_id || '—'}
                        </td>
                        <td className='border-b border-border px-3.5 py-2.5 font-mono text-muted-foreground tabular-nums'>
                          {rec.updated_at?.slice(0, 10)}
                        </td>
                        {canManageRows && (
                          <td className='border-b border-border px-3.5 py-2 text-right'>
                            <RowActions
                              items={[
                                {
                                  key: 'edit',
                                  label: t('common.edit'),
                                  emphasis: true,
                                  hidden: !canUpdate,
                                  onSelect: () => openEdit(rec),
                                },
                                {
                                  key: 'delete',
                                  label: t('common.delete'),
                                  icon: <Trash2 className='size-3.5' />,
                                  destructive: true,
                                  hidden: !canDelete,
                                  onSelect: () => setDeletingRecord(rec),
                                },
                              ]}
                            />
                          </td>
                        )}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </DataTableShell>
          </>
        )}
      </Main>

      <RecordFormDrawer
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        editingRecord={editingRecord}
        fields={activeModel?.fields || []}
        fieldLabel={fieldLabel}
        formOrgId={formOrgId}
        onFormOrgIdChange={setFormOrgId}
        formData={formData}
        onFormDataChange={setFormData}
        fieldErrors={fieldErrors}
        onFieldErrorsChange={setFieldErrors}
        canSubmit={editingRecord ? canUpdate : canCreate}
        isSaving={isSaving}
        onSubmitValid={() => {
          if (editingRecord) {
            updateMut.mutate()
          } else {
            createMut.mutate()
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(deletingRecord)}
        onOpenChange={(open) => {
          if (!open) setDeletingRecord(null)
        }}
        destructive
        title={t('common.dangerConfirmTitle')}
        desc={t('common.dangerConfirmDesc', {
          name: deletingRecord?.id ?? '',
        })}
        confirmText={t('common.delete')}
        isLoading={deleteMut.isPending}
        handleConfirm={() => {
          if (deletingRecord) deleteMut.mutate(deletingRecord.id)
        }}
      />
    </>
  )
}
