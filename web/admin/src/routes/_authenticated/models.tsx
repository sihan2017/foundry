import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  Boxes,
  Database,
  ExternalLink,
  HardDrive,
  Plus,
  Rocket,
  Save,
  Trash2,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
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
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { TopBarActions } from '@/components/top-bar-actions'
import { PageHeader, SplitWorkspace } from '@/components/workspace'
import {
  ModelDdlTab,
  ModelFieldsTab,
  ModelRulesTab,
} from '@/features/models/model-schema-tabs'
import {
  EMPTY_MODEL,
  type FieldDef,
  type ModelDef,
  type ValidationRule,
} from '@/features/models/model-types'

export type { FieldDef, ModelDef, ValidationRule }

export const Route = createFileRoute('/_authenticated/models')({
  component: ModelsPage,
})

function ModelsPage() {
  const { t, locale } = useI18n()
  const { hasPermission: can, pageAccess } = useAuthStore((state) => state.auth)
  const canManage = can('ui:models:manage')
  const canCreate = canManage && can('api:meta.model.create')
  const canEdit = canManage && can('api:meta.model.update')
  const canReadDetail = can('api:meta.model.detail')
  const canReadDDL = can('api:meta.model.ddl')
  const qc = useQueryClient()
  const navigate = useNavigate()

  const modelsQuery = useQuery({
    queryKey: ['meta-models'],
    queryFn: async () =>
      (await apiGet<ModelDef[] | null>('/api/v1/meta/models')) ?? [],
  })
  const models = modelsQuery.data ?? []

  const [selectedName, setSelectedName] = useState<string>('')
  const [draftOverride, setDraftOverride] = useState<ModelDef | null>(null)
  const [isNew, setIsNew] = useState(false)
  const [confirmMaterialize, setConfirmMaterialize] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const resolvedName = selectedName || models[0]?.name || ''
  const detailQuery = useQuery({
    queryKey: ['meta-model-detail', resolvedName],
    queryFn: () => apiGet<ModelDef>(`/api/v1/meta/models/${resolvedName}`),
    enabled: !isNew && !!resolvedName && canReadDetail,
  })
  const detail = detailQuery.data
  const summary = models.find((model) => model.name === resolvedName)
  const draft = draftOverride ?? detail ?? summary ?? EMPTY_MODEL
  const showForm = isNew || (canReadDetail && !!detail)
  const canSave = isNew ? canCreate : canEdit && showForm
  const showDDL = !isNew && !!resolvedName && canReadDDL

  const setDraft = (updater: ModelDef | ((prev: ModelDef) => ModelDef)) => {
    setDraftOverride(typeof updater === 'function' ? updater(draft) : updater)
  }

  const ddlQuery = useQuery({
    queryKey: ['meta-ddl', resolvedName],
    queryFn: () =>
      apiGet<{ ddl: string }>(`/api/v1/meta/models/${resolvedName}/ddl`),
    enabled: showDDL,
  })

  const saveDraft = () =>
    isNew
      ? apiPost<ModelDef>('/api/v1/meta/models', draft)
      : apiPut<ModelDef>(`/api/v1/meta/models/${resolvedName}`, draft)

  const refreshModel = (model: ModelDef) => {
    setIsNew(false)
    setSelectedName(model.name)
    setDraftOverride(null)
    qc.setQueryData(['meta-model-detail', model.name], model)
    void qc.invalidateQueries({ queryKey: ['meta-models'] })
    void qc.invalidateQueries({ queryKey: ['meta-ddl', model.name] })
    if (model.status === 'published') {
      void qc.invalidateQueries({ queryKey: ['ledger-models'] })
      void qc.invalidateQueries({ queryKey: ['authz-catalog'] })
    }
  }

  const saveMut = useMutation({
    mutationFn: saveDraft,
    onSuccess: (saved) => {
      toast.success(t('meta.savedToast'))
      refreshModel(saved)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const publishMut = useMutation({
    mutationFn: async () => {
      let name = resolvedName
      if (isNew || draftOverride) {
        const saved = await saveDraft()
        refreshModel(saved)
        name = saved.name
      }
      return apiPost<ModelDef>(`/api/v1/meta/models/${name}/publish`, {})
    },
    onSuccess: (model) => {
      toast.success(t('meta.publishedToast', { name: model.name }))
      refreshModel(model)
      void qc.invalidateQueries({ queryKey: ['permissions'] })
      void useAuthStore.getState().auth.hydrate(true)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const materializeMut = useMutation({
    mutationFn: () =>
      apiPost<{ model: ModelDef; migrated_rows: number }>(
        `/api/v1/meta/models/${draft.name}/materialize`,
        {}
      ),
    onSuccess: (res) => {
      setConfirmMaterialize(false)
      toast.success(t('meta.materializedToast', { rows: res.migrated_rows }))
      refreshModel(res.model)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteMut = useMutation({
    mutationFn: () => apiDelete(`/api/v1/meta/models/${draft.name}`),
    onSuccess: () => {
      setConfirmDelete(false)
      toast.success(t('meta.deletedToast'))
      setSelectedName('')
      setIsNew(false)
      setDraftOverride(null)
      qc.setQueryData<ModelDef[]>(['meta-models'], (current) =>
        current?.filter((model) => model.name !== draft.name)
      )
      qc.removeQueries({ queryKey: ['meta-model-detail', draft.name] })
      qc.removeQueries({ queryKey: ['meta-ddl', draft.name] })
      void qc.invalidateQueries({ queryKey: ['meta-models'] })
      void qc.invalidateQueries({ queryKey: ['ledger-models'] })
      void qc.invalidateQueries({ queryKey: ['authz-catalog'] })
      void useAuthStore.getState().auth.hydrate(true)
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const updateField = (idx: number, patch: Partial<FieldDef>) => {
    setDraft((prev) => {
      const next = [...prev.fields]
      next[idx] = { ...next[idx], ...patch }
      return { ...prev, fields: next }
    })
  }

  const addField = () => {
    setDraft((prev) => ({
      ...prev,
      fields: [
        ...prev.fields,
        {
          name: `field_${prev.fields.length + 1}`,
          label: `扩展字段 ${prev.fields.length + 1}`,
          type: 'string',
          required: false,
          indexed: false,
          unique: false,
          searchable: true,
          show_in_list: true,
        },
      ],
    }))
  }

  const removeField = (idx: number) => {
    setDraft((prev) => ({
      ...prev,
      fields: prev.fields.filter((_, i) => i !== idx),
    }))
  }

  const addRule = () => {
    setDraft((prev) => ({
      ...prev,
      validations: [
        ...(prev.validations || []),
        {
          name: `rule_${(prev.validations?.length || 0) + 1}`,
          expression: 'true',
          message: '业务校验规则未通过',
        },
      ],
    }))
  }

  const startCreateModel = () => {
    setIsNew(true)
    setSelectedName('')
    setDraftOverride(structuredClone(EMPTY_MODEL))
  }

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main fixed className='gap-3 py-3 sm:py-3.5'>
        <PageHeader
          title={t('meta.title')}
          actions={
            canCreate ? (
              <Button size='sm' onClick={startCreateModel}>
                <Plus className='size-3.5' />
                {t('meta.createModelBtn')}
              </Button>
            ) : undefined
          }
        />

        <SplitWorkspace
          className='lg:grid-cols-[17.5rem_minmax(0,1fr)] xl:grid-cols-[18rem_minmax(0,1fr)]'
          aside={
            <>
              <div className='flex shrink-0 items-center gap-2 border-b border-border px-3 py-2.5 text-xs font-semibold text-foreground tabular-nums'>
                <Boxes className='h-4 w-4 text-primary' />
                {t('meta.modelListTitle')} ({models.length})
              </div>
              <div className='min-h-0 flex-1 space-y-1.5 overflow-y-auto overscroll-contain p-2.5'>
                <QueryState
                  isLoading={modelsQuery.isLoading}
                  isFetching={modelsQuery.isFetching}
                  error={modelsQuery.error}
                  isEmpty={models.length === 0}
                  emptyAction={
                    canCreate ? (
                      <Button
                        type='button'
                        size='sm'
                        onClick={startCreateModel}
                      >
                        <Plus className='size-3.5' />
                        {t('meta.createModelBtn')}
                      </Button>
                    ) : undefined
                  }
                  onRetry={() => void modelsQuery.refetch()}
                  skeleton={
                    <div className='space-y-2 py-1'>
                      <Skeleton className='h-14 w-full rounded-md' />
                      <Skeleton className='h-14 w-full rounded-md' />
                      <Skeleton className='h-14 w-full rounded-md' />
                    </div>
                  }
                >
                  {models.map((m) => {
                    const active = !isNew && m.name === resolvedName
                    const title =
                      locale === 'en-US' && m.display_name_en
                        ? m.display_name_en
                        : m.display_name
                    return (
                      <button
                        key={m.name}
                        type='button'
                        onClick={() => {
                          setIsNew(false)
                          setSelectedName(m.name)
                          setDraftOverride(null)
                        }}
                        className={`w-full rounded-md border p-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden ${
                          active
                            ? 'border-primary bg-primary/5'
                            : 'border-border hover:bg-muted/60'
                        }`}
                      >
                        <div className='flex items-center justify-between gap-1'>
                          <span className='truncate text-sm font-semibold'>
                            {title}
                          </span>
                          <StatusBadge
                            status={
                              m.status === 'published' ? 'active' : 'pending'
                            }
                            label={`${m.status} v${m.version || 1}`}
                          />
                        </div>
                        <div className='mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-muted-foreground'>
                          <span className='font-mono'>dyn.{m.name}</span>
                          <div className='flex items-center gap-1 tabular-nums'>
                            <Badge
                              variant='outline'
                              className='px-1 py-0 font-mono text-[10px]'
                            >
                              {m.storage_strategy === 'table' ? (
                                <span className='flex items-center gap-0.5'>
                                  <HardDrive className='h-2.5 w-2.5' /> table
                                </span>
                              ) : (
                                <span className='flex items-center gap-0.5'>
                                  <Database className='h-2.5 w-2.5' /> jsonb
                                </span>
                              )}
                            </Badge>
                            <span>{m.record_count ?? 0}</span>
                          </div>
                        </div>
                      </button>
                    )
                  })}
                </QueryState>
              </div>
            </>
          }
        >
          {(isNew || !!resolvedName) && (
            <Card className='flex min-h-0 flex-1 flex-col overflow-hidden'>
              <CardHeader className='flex shrink-0 flex-row flex-wrap items-start justify-between gap-2 border-b border-border pb-3'>
                <div className='min-w-0'>
                  <CardTitle className='truncate text-sm'>
                    {isNew
                      ? t('meta.createModelBtn')
                      : `${draft.display_name || draft.name} (dyn.${draft.name})`}
                  </CardTitle>
                  <CardDescription className='text-xs'>
                    {draft.storage_strategy === 'table'
                      ? `${t('meta.strategyTable')}: ${draft.table_name || `dyn_t_${draft.name}`}`
                      : t('meta.strategyJsonb')}
                  </CardDescription>
                </div>
                <div className='flex flex-wrap items-center gap-1.5'>
                  {!isNew &&
                    draft.status === 'published' &&
                    pageAccess.includes('dyn_data') &&
                    can(`dyn.${draft.name}:read`) && (
                      <Button
                        size='sm'
                        variant='outline'
                        onClick={() =>
                          navigate({
                            to: '/data',
                            search: { model: draft.name } as never,
                          })
                        }
                      >
                        <ExternalLink className='me-1 h-3.5 w-3.5' />
                        {t('meta.openDataBtn')}
                      </Button>
                    )}
                  {canSave && (
                    <Button
                      size='sm'
                      variant='outline'
                      loading={saveMut.isPending}
                      disabled={publishMut.isPending}
                      onClick={() => saveMut.mutate()}
                    >
                      {!saveMut.isPending ? (
                        <Save className='me-1 h-3.5 w-3.5' />
                      ) : null}
                      {t('meta.saveBtn')}
                    </Button>
                  )}
                  {canManage && can('api:meta.model.publish') && (
                    <Button
                      size='sm'
                      loading={publishMut.isPending}
                      disabled={
                        saveMut.isPending ||
                        ((isNew || !!draftOverride) && !canSave)
                      }
                      onClick={() => publishMut.mutate()}
                    >
                      {!publishMut.isPending ? (
                        <Rocket className='me-1 h-3.5 w-3.5' />
                      ) : null}
                      {t('meta.publishBtn')}
                    </Button>
                  )}
                  {canManage &&
                    can('api:meta.model.materialize') &&
                    !isNew &&
                    draft.storage_strategy === 'jsonb' && (
                      <Button
                        size='sm'
                        variant='secondary'
                        loading={materializeMut.isPending}
                        disabled={!!draftOverride}
                        onClick={() => setConfirmMaterialize(true)}
                      >
                        {!materializeMut.isPending ? (
                          <HardDrive className='me-1 h-3.5 w-3.5' />
                        ) : null}
                        {t('meta.materializeBtn')}
                      </Button>
                    )}
                  {canManage &&
                    can('api:meta.model.delete') &&
                    !isNew &&
                    (draft.record_count ?? 0) === 0 && (
                      <Button
                        size='icon'
                        variant='destructive'
                        className='size-8'
                        aria-label={t('meta.deleteBtn')}
                        loading={deleteMut.isPending}
                        onClick={() => setConfirmDelete(true)}
                      >
                        {!deleteMut.isPending ? (
                          <Trash2 className='h-3.5 w-3.5' />
                        ) : null}
                      </Button>
                    )}
                </div>
              </CardHeader>

              <CardContent className='min-h-0 flex-1 space-y-3 overflow-y-auto overscroll-contain pt-3'>
                {showForm && (
                  <fieldset
                    disabled={!canSave}
                    className='grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4'
                  >
                    <div className='space-y-1'>
                      <Label className='text-xs'>{t('meta.modelName')}</Label>
                      <Input
                        value={draft.name}
                        disabled={!isNew}
                        placeholder='sales_order'
                        className='h-8 font-mono text-xs'
                        onChange={(e) =>
                          setDraft({ ...draft, name: e.target.value })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>{t('meta.displayName')}</Label>
                      <Input
                        value={draft.display_name}
                        className='h-8 text-xs'
                        onChange={(e) =>
                          setDraft({ ...draft, display_name: e.target.value })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>
                        {t('meta.displayNameEn')}
                      </Label>
                      <Input
                        value={draft.display_name_en || ''}
                        className='h-8 text-xs'
                        onChange={(e) =>
                          setDraft({
                            ...draft,
                            display_name_en: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className='space-y-1'>
                      <Label className='text-xs'>
                        {t('meta.storageStrategy')}
                      </Label>
                      <Select
                        value={draft.storage_strategy}
                        disabled={!isNew}
                        onValueChange={(v) =>
                          setDraft({
                            ...draft,
                            storage_strategy: v as 'jsonb' | 'table',
                          })
                        }
                      >
                        <SelectTrigger className='h-8 text-xs'>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value='jsonb'>
                            {t('meta.strategyJsonb')}
                          </SelectItem>
                          <SelectItem value='table'>
                            {t('meta.strategyTable')}
                          </SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className='space-y-1 sm:col-span-2 lg:col-span-4'>
                      <Label className='text-xs'>{t('meta.description')}</Label>
                      <Input
                        value={draft.description || ''}
                        className='h-8 text-xs'
                        onChange={(e) =>
                          setDraft({ ...draft, description: e.target.value })
                        }
                      />
                    </div>
                  </fieldset>
                )}

                {canReadDetail &&
                !isNew &&
                (detailQuery.isLoading || detailQuery.error) ? (
                  <QueryState
                    isLoading={detailQuery.isLoading}
                    isFetching={detailQuery.isFetching}
                    error={detailQuery.error}
                    onRetry={() => void detailQuery.refetch()}
                    skeleton={
                      <div className='space-y-2.5'>
                        <div className='grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4'>
                          <Skeleton className='h-12 w-full' />
                          <Skeleton className='h-12 w-full' />
                          <Skeleton className='h-12 w-full' />
                          <Skeleton className='h-12 w-full' />
                        </div>
                        <Skeleton className='h-48 w-full' />
                      </div>
                    }
                  />
                ) : null}

                {(showForm || showDDL) && (
                  <Tabs
                    key={showForm ? 'details' : 'ddl-only'}
                    defaultValue={showForm ? 'fields' : 'ddl'}
                  >
                    <TabsList className='h-8'>
                      {showForm && (
                        <>
                          <TabsTrigger
                            value='fields'
                            className='text-xs tabular-nums'
                          >
                            {t('meta.fieldsTab')} ({draft.fields.length})
                          </TabsTrigger>
                          <TabsTrigger
                            value='rules'
                            className='text-xs tabular-nums'
                          >
                            {t('meta.rulesTab')} (
                            {draft.validations?.length || 0})
                          </TabsTrigger>
                        </>
                      )}
                      {showDDL && (
                        <TabsTrigger value='ddl' className='text-xs'>
                          {t('meta.ddlTab')}
                        </TabsTrigger>
                      )}
                    </TabsList>

                    {showForm && (
                      <>
                        <TabsContent value='fields' className='pt-2'>
                          <ModelFieldsTab
                            fields={draft.fields}
                            canSave={canSave}
                            onAddField={addField}
                            onUpdateField={updateField}
                            onRemoveField={removeField}
                          />
                        </TabsContent>

                        <TabsContent value='rules' className='pt-2'>
                          <ModelRulesTab
                            validations={draft.validations || []}
                            canSave={canSave}
                            onAddRule={addRule}
                            onChangeValidations={(next) =>
                              setDraft({ ...draft, validations: next })
                            }
                          />
                        </TabsContent>
                      </>
                    )}

                    {showDDL && (
                      <TabsContent value='ddl' className='pt-2'>
                        <ModelDdlTab
                          draft={draft}
                          ddl={ddlQuery.data?.ddl}
                          isLoading={ddlQuery.isLoading}
                          isFetching={ddlQuery.isFetching}
                          error={ddlQuery.error}
                          onRetry={() => void ddlQuery.refetch()}
                        />
                      </TabsContent>
                    )}
                  </Tabs>
                )}
              </CardContent>
            </Card>
          )}
        </SplitWorkspace>
      </Main>

      <ConfirmDialog
        open={confirmMaterialize}
        onOpenChange={(open) => {
          if (!open && !materializeMut.isPending) setConfirmMaterialize(false)
        }}
        title={t('meta.materializeConfirmTitle')}
        desc={t('meta.materializeConfirmDesc', {
          name: draft.display_name || draft.name,
        })}
        confirmText={t('meta.materializeBtn')}
        destructive
        isLoading={materializeMut.isPending}
        handleConfirm={() => materializeMut.mutate()}
      />

      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={(open) => {
          if (!open && !deleteMut.isPending) setConfirmDelete(false)
        }}
        title={t('meta.deleteConfirmTitle')}
        desc={t('meta.deleteConfirmDesc', {
          name: draft.display_name || draft.name,
        })}
        confirmText={t('common.delete')}
        destructive
        isLoading={deleteMut.isPending}
        handleConfirm={() => deleteMut.mutate()}
      />
    </>
  )
}
