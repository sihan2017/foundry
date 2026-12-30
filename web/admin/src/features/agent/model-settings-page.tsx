import { useMemo, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import {
  ArrowRight,
  Brain,
  CheckCircle2,
  Download,
  Eye,
  KeyRound,
  Pencil,
  PlugZap,
  Plus,
  Server,
  Sparkles,
  Star,
  Trash2,
  Wrench,
  XCircle,
} from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { TopBarActions } from '@/components/top-bar-actions'
import { PageHeader } from '@/components/workspace/page-header'
import { RowActions } from '@/components/workspace/row-actions'
import { SplitWorkspace } from '@/components/workspace/split-workspace'
import { DiscoverModelsDrawer } from './discover-models-drawer'
import { ModelDrawer } from './model-drawer'
import {
  emptyModelForm,
  emptyProviderForm,
  formatContextWindow,
  modelToForm,
  parseOptionalFloat,
  parseOptionalInt,
  PROTOCOL_I18N_KEY,
  providerToForm,
  slugifyModelCode,
  type AgentModelProfile,
  type AgentModelProvider,
  type DiscoveredModel,
  type DiscoverModelsPayload,
  type DiscoverModelsResult,
  type ModelFormState,
  type ProviderFormState,
  type TestModelResult,
} from './model-settings-types'
import { ProviderDrawer } from './provider-drawer'
import { ToolPolicyPanel } from './tool-policy-panel'

export type { AgentModelProfile, AgentModelProvider }

function ProvidersSkeleton() {
  return (
    <div className='grid items-start gap-3 lg:grid-cols-[16.5rem_minmax(0,1fr)]'>
      <div className='space-y-2 rounded-lg border border-border bg-card p-3 shadow-card'>
        <Skeleton className='h-3.5 w-24' />
        {[0, 1, 2].map((i) => (
          <div key={i} className='space-y-1.5 rounded-lg px-2 py-2'>
            <Skeleton className='h-4 w-32' />
            <Skeleton className='h-3 w-full' />
          </div>
        ))}
      </div>
      <div className='space-y-4'>
        <Card className='gap-3 px-5 py-4'>
          <div className='flex items-start justify-between gap-3'>
            <div className='space-y-2'>
              <Skeleton className='h-5 w-48' />
              <Skeleton className='h-3.5 w-72' />
            </div>
            <Skeleton className='h-8 w-36' />
          </div>
        </Card>
        {[0, 1].map((i) => (
          <Card key={i} className='gap-3 px-4 py-3.5'>
            <div className='flex items-start justify-between gap-3'>
              <div className='space-y-2'>
                <Skeleton className='h-4 w-44' />
                <Skeleton className='h-3.5 w-64' />
                <Skeleton className='h-4 w-52' />
              </div>
              <Skeleton className='h-8 w-28' />
            </div>
          </Card>
        ))}
      </div>
    </div>
  )
}

export function AIModelsPage() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const canManage = useAuthStore((s) =>
    s.auth.hasPermission('agent:model:write')
  )

  const [activeSection, setActiveSection] = useState<'models' | 'tools'>(
    'models'
  )
  const [selectedProviderId, setSelectedProviderId] = useState('')
  const [providerDrawerOpen, setProviderDrawerOpen] = useState(false)
  const [editingProvider, setEditingProvider] =
    useState<AgentModelProvider | null>(null)
  const [providerForm, setProviderForm] =
    useState<ProviderFormState>(emptyProviderForm)
  const [deletingProvider, setDeletingProvider] =
    useState<AgentModelProvider | null>(null)

  const [modelDrawerOpen, setModelDrawerOpen] = useState(false)
  const [editingModel, setEditingModel] = useState<AgentModelProfile | null>(
    null
  )
  const [modelForm, setModelForm] = useState<ModelFormState>(() =>
    emptyModelForm('')
  )
  const [deletingModel, setDeletingModel] =
    useState<AgentModelProfile | null>(null)
  const [testResults, setTestResults] = useState<
    Record<string, TestModelResult>
  >({})

  const [discoverDrawerOpen, setDiscoverDrawerOpen] = useState(false)
  const [discoverTargetProvider, setDiscoverTargetProvider] =
    useState<AgentModelProvider | null>(null)
  const [discoveredModels, setDiscoveredModels] = useState<DiscoveredModel[]>([])
  const [discoveredBaseUrl, setDiscoveredBaseUrl] = useState('')
  const [discoverSearch, setDiscoverSearch] = useState('')
  const [discoverOnlyRecommended, setDiscoverOnlyRecommended] = useState(true)
  const [selectedImportIds, setSelectedImportIds] = useState<string[]>([])
  const [isImportingBatch, setIsImportingBatch] = useState(false)

  const providersQuery = useQuery({
    queryKey: ['agent-providers'],
    queryFn: () => apiGet<AgentModelProvider[]>('/api/v1/agent/providers'),
  })

  const providers = useMemo(
    () => providersQuery.data ?? [],
    [providersQuery.data]
  )

  const allModels = useMemo(() => {
    const flat: AgentModelProfile[] = []
    for (const p of providers) {
      for (const m of p.models ?? []) flat.push(m)
    }
    flat.sort((a, b) => {
      if (a.is_default !== b.is_default) return a.is_default ? -1 : 1
      return a.priority - b.priority
    })
    return flat
  }, [providers])

  const activeProvider = useMemo(
    () =>
      providers.find((p) => p.id === selectedProviderId) ?? providers[0] ?? null,
    [providers, selectedProviderId]
  )

  const activeRouteChain = useMemo(() => {
    const enabled = allModels.filter(
      (m) => m.enabled && m.provider_enabled && m.has_api_key
    )
    if (enabled.length === 0) return []
    const byId = new Map(enabled.map((m) => [m.id, m]))
    const primary = enabled[0]
    const chain: AgentModelProfile[] = []
    const seen = new Set<string>()
    const push = (m: AgentModelProfile) => {
      if (!seen.has(m.id)) {
        seen.add(m.id)
        chain.push(m)
      }
    }
    push(primary)
    for (const fid of primary.fallback_ids ?? []) {
      const fb = byId.get(fid)
      if (fb) push(fb)
    }
    for (const m of enabled) push(m)
    return chain
  }, [allModels])

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['agent-providers'] })
    void qc.invalidateQueries({ queryKey: ['agent-status'] })
  }

  const discoverMut = useMutation({
    mutationFn: (payload: DiscoverModelsPayload) =>
      apiPost<DiscoverModelsResult>(
        '/api/v1/agent/providers/discover-models',
        payload
      ),
    onSuccess: (res) => {
      setDiscoveredModels(res.models ?? [])
      setDiscoveredBaseUrl(res.resolved_base_url || '')
      toast.success(
        t('aiModels.toastDiscovered', {
          count: res.models?.length ?? 0,
          url: res.resolved_base_url,
        })
      )
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const applyDiscoveredToForm = (dm: DiscoveredModel) => {
    const slug = slugifyModelCode(dm.id)
    setModelForm((prev) => ({
      ...prev,
      model: dm.id,
      code: prev.code.trim() ? prev.code : slug,
      name: prev.name.trim() ? prev.name : dm.display_name || dm.id,
      context_window: String(dm.context_window || 128000),
      max_input_tokens:
        dm.max_input_tokens != null ? String(dm.max_input_tokens) : '',
      max_tokens: dm.max_tokens != null ? String(dm.max_tokens) : '',
      max_completion_tokens:
        dm.max_completion_tokens != null
          ? String(dm.max_completion_tokens)
          : '',
      temperature: dm.temperature != null ? String(dm.temperature) : '',
      reasoning_effort: dm.reasoning_effort ?? '',
      supports_vision: dm.supports_vision,
      supports_tools: dm.supports_tools,
      supports_reasoning: dm.supports_reasoning,
      image_detail: dm.image_detail || 'auto',
    }))
    toast.success(t('aiModels.toastAppliedParams', { id: dm.id }))
  }

  const openBatchDiscover = (provider: AgentModelProvider) => {
    setDiscoverTargetProvider(provider)
    setDiscoverSearch('')
    setDiscoverOnlyRecommended(true)
    setSelectedImportIds([])
    setDiscoveredModels([])
    setDiscoveredBaseUrl(provider.base_url)
    setDiscoverDrawerOpen(true)
    discoverMut.mutate({ provider_id: provider.id })
  }

  const handleBatchImport = async () => {
    if (!discoverTargetProvider || selectedImportIds.length === 0) return
    const existingModelIds = new Set(
      (discoverTargetProvider.models ?? []).map((m) => m.model)
    )
    const toImport = discoveredModels.filter(
      (dm) =>
        selectedImportIds.includes(dm.id) && !existingModelIds.has(dm.id)
    )
    if (toImport.length === 0) {
      toast.info(t('aiModels.toastImportSkipped'))
      return
    }
    setIsImportingBatch(true)
    let okCount = 0
    let failCount = 0
    for (const [idx, dm] of toImport.entries()) {
      const code = slugifyModelCode(dm.id) || `model-${Date.now()}-${idx}`
      try {
        await apiPost('/api/v1/agent/models', {
          provider_id: discoverTargetProvider.id,
          code,
          name: dm.display_name || dm.id,
          model: dm.id,
          enabled: true,
          is_default: allModels.length === 0 && idx === 0,
          priority: 100 + idx * 10,
          fallback_ids: [],
          context_window: dm.context_window || 128000,
          max_input_tokens: dm.max_input_tokens ?? null,
          max_history_messages: 24,
          max_tokens: dm.max_tokens ?? null,
          max_completion_tokens: dm.max_completion_tokens ?? null,
          temperature: dm.temperature ?? null,
          reasoning_effort: dm.reasoning_effort ?? '',
          supports_vision: dm.supports_vision,
          supports_tools: dm.supports_tools,
          supports_reasoning: dm.supports_reasoning,
          image_detail: dm.image_detail || 'auto',
        })
        okCount++
      } catch {
        failCount++
      }
    }
    setIsImportingBatch(false)
    invalidateAll()
    setDiscoverDrawerOpen(false)
    if (failCount === 0) {
      toast.success(t('aiModels.toastImportSuccess', { count: okCount }))
    } else {
      toast.warning(
        t('aiModels.toastImportPartial', { ok: okCount, fail: failCount })
      )
    }
  }

  const saveProviderMut = useMutation({
    mutationFn: () => {
      const code = providerForm.code.trim()
      const name = providerForm.name.trim() || code
      const payload = {
        code,
        name,
        description: providerForm.description.trim(),
        protocol: providerForm.protocol,
        base_url: providerForm.base_url.trim(),
        api_key: providerForm.api_key.trim(),
        by_azure: providerForm.protocol === 'azure_openai',
        api_version: providerForm.api_version.trim(),
        timeout_seconds: parseOptionalInt(providerForm.timeout_seconds) ?? 60,
        enabled: providerForm.enabled,
      }
      return editingProvider
        ? apiPut<AgentModelProvider>(
            `/api/v1/agent/providers/${editingProvider.id}`,
            payload
          )
        : apiPost<AgentModelProvider>('/api/v1/agent/providers', payload)
    },
    onSuccess: (saved) => {
      toast.success(
        editingProvider
          ? t('aiModels.toastProviderSaved')
          : t('aiModels.toastProviderCreated')
      )
      setSelectedProviderId(saved.id)
      setProviderDrawerOpen(false)
      setEditingProvider(null)
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const toggleProviderMut = useMutation({
    mutationFn: ({
      provider,
      enabled,
    }: {
      provider: AgentModelProvider
      enabled: boolean
    }) =>
      apiPut<AgentModelProvider>(`/api/v1/agent/providers/${provider.id}`, {
        name: provider.name,
        description: provider.description,
        protocol: provider.protocol,
        base_url: provider.base_url,
        api_key: '',
        by_azure: provider.by_azure,
        api_version: provider.api_version,
        timeout_seconds: provider.timeout_seconds,
        enabled,
      }),
    onSuccess: () => {
      toast.success(t('aiModels.toastProviderToggled'))
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteProviderMut = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/agent/providers/${id}`),
    onSuccess: () => {
      toast.success(t('aiModels.toastProviderDeleted'))
      setDeletingProvider(null)
      setSelectedProviderId('')
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveModelMut = useMutation({
    mutationFn: async () => {
      let extraFields: Record<string, unknown> | undefined
      if (modelForm.extra_fields_json.trim()) {
        extraFields = JSON.parse(modelForm.extra_fields_json) as Record<
          string,
          unknown
        >
      }
      const payload = {
        provider_id: modelForm.provider_id,
        code: modelForm.code.trim(),
        name: modelForm.name.trim(),
        description: modelForm.description.trim(),
        model: modelForm.model.trim(),
        enabled: modelForm.enabled,
        is_default: modelForm.is_default,
        priority: parseOptionalInt(modelForm.priority) ?? 100,
        fallback_ids: modelForm.fallback_ids,
        context_window: parseOptionalInt(modelForm.context_window) ?? 128000,
        max_input_tokens: parseOptionalInt(modelForm.max_input_tokens),
        max_history_messages:
          parseOptionalInt(modelForm.max_history_messages) ?? 24,
        max_tokens: parseOptionalInt(modelForm.max_tokens),
        max_completion_tokens: parseOptionalInt(
          modelForm.max_completion_tokens
        ),
        temperature: parseOptionalFloat(modelForm.temperature),
        top_p: parseOptionalFloat(modelForm.top_p),
        presence_penalty: parseOptionalFloat(modelForm.presence_penalty),
        frequency_penalty: parseOptionalFloat(modelForm.frequency_penalty),
        seed: parseOptionalInt(modelForm.seed),
        timeout_seconds: parseOptionalInt(modelForm.timeout_seconds),
        reasoning_effort: modelForm.reasoning_effort,
        stop_sequences: modelForm.stop_sequences
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        extra_fields: extraFields,
        supports_vision: modelForm.supports_vision,
        supports_tools: modelForm.supports_tools,
        supports_reasoning: modelForm.supports_reasoning,
        image_detail: modelForm.image_detail,
      }
      return editingModel
        ? apiPut<AgentModelProfile>(
            `/api/v1/agent/models/${editingModel.id}`,
            payload
          )
        : apiPost<AgentModelProfile>('/api/v1/agent/models', payload)
    },
    onSuccess: () => {
      toast.success(
        editingModel
          ? t('aiModels.toastModelUpdated')
          : t('aiModels.toastModelCreated')
      )
      setModelDrawerOpen(false)
      setEditingModel(null)
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const quickToggleModelMut = useMutation({
    mutationFn: ({
      model,
      patch,
    }: {
      model: AgentModelProfile
      patch: Partial<AgentModelProfile>
    }) =>
      apiPut<AgentModelProfile>(`/api/v1/agent/models/${model.id}`, {
        ...model,
        ...patch,
      }),
    onSuccess: () => {
      toast.success(t('aiModels.toastModelRouteUpdated'))
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteModelMut = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/agent/models/${id}`),
    onSuccess: () => {
      toast.success(t('aiModels.toastModelDeleted'))
      setDeletingModel(null)
      invalidateAll()
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const testModelMut = useMutation({
    mutationFn: (id: string) =>
      apiPost<TestModelResult>(`/api/v1/agent/models/${id}/test`),
    onSuccess: (res, id) => {
      setTestResults((prev) => ({ ...prev, [id]: res }))
      if (res.ok) {
        toast.success(t('aiModels.toastTestSuccess', { ms: res.latency_ms }))
      } else {
        toast.error(
          t('aiModels.toastTestFailed', {
            error: res.error || t('aiModels.toastTestDefaultError'),
          })
        )
      }
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const openCreateProvider = () => {
    setEditingProvider(null)
    setProviderForm(emptyProviderForm())
    setProviderDrawerOpen(true)
  }

  const openEditProvider = (p: AgentModelProvider) => {
    setEditingProvider(p)
    setProviderForm(providerToForm(p))
    setProviderDrawerOpen(true)
  }

  const openCreateModel = (provider: AgentModelProvider) => {
    setEditingModel(null)
    setModelForm(emptyModelForm(provider.id))
    setModelDrawerOpen(true)
  }

  const openEditModel = (m: AgentModelProfile) => {
    setEditingModel(m)
    setModelForm(modelToForm(m))
    setModelDrawerOpen(true)
  }

  const fallbackOptions = allModels.filter(
    (m) => !editingModel || m.id !== editingModel.id
  )

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main className='space-y-4'>
        <PageHeader
          title={t('aiModels.pageTitle')}
          description={t('aiModels.pageDesc')}
          actions={
            canManage && activeSection === 'models' ? (
              <Button size='sm' onClick={openCreateProvider}>
                <Plus className='size-4' />
                {t('aiModels.addProvider')}
              </Button>
            ) : null
          }
        />

        <Tabs
          value={activeSection}
          onValueChange={(v) => setActiveSection(v as 'models' | 'tools')}
          className='space-y-4'
        >
          <TabsList>
            <TabsTrigger value='models' className='gap-1.5'>
              <Sparkles className='size-3.5' />
              {t('aiModels.tabModels')}
            </TabsTrigger>
            <TabsTrigger value='tools' className='gap-1.5'>
              <Wrench className='size-3.5' />
              {t('aiModels.tabTools')}
            </TabsTrigger>
          </TabsList>

          <TabsContent value='models' className='space-y-4'>
            <Card className='gap-2.5 px-4 py-3.5'>
              <div className='flex flex-wrap items-center justify-between gap-2'>
                <div className='flex items-center gap-2'>
                  <Sparkles className='size-4 text-primary' />
                  <span className='text-sm font-semibold'>
                    {t('aiModels.routeChainTitle')}
                  </span>
                </div>
                <span className='text-xs text-muted-foreground'>
                  {t('aiModels.routeChainHint')}
                </span>
              </div>
              {activeRouteChain.length > 0 ? (
                <div className='flex flex-wrap items-center gap-2 pt-1'>
                  {activeRouteChain.map((m, idx) => (
                    <div key={m.id} className='flex items-center gap-2'>
                      <div
                        className={cn(
                          'inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs',
                          idx === 0
                            ? 'border-primary/40 bg-sidebar-active font-medium text-sidebar-active-foreground'
                            : 'border-border bg-muted/45 text-foreground'
                        )}
                      >
                        <span className='font-mono text-[10px] opacity-75'>
                          {idx === 0
                            ? t('aiModels.routePrimary')
                            : t('aiModels.routeBackup', { index: idx })}
                        </span>
                        <span>
                          {m.provider_name ? `${m.provider_name} · ` : ''}
                          {m.name}
                        </span>
                        <code className='rounded bg-card px-1.5 py-0.5 text-[10px] text-muted-foreground'>
                          {m.model}
                        </code>
                        {m.supports_vision && (
                          <Eye
                            className='size-3.5 text-primary'
                            aria-label={t('aiModels.supportsVisionAria')}
                          />
                        )}
                      </div>
                      {idx < activeRouteChain.length - 1 && (
                        <ArrowRight className='size-3.5 text-muted-foreground' />
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className='text-xs text-muted-foreground'>
                  {t('aiModels.routeEmpty')}
                </p>
              )}
            </Card>

            <QueryState
              isLoading={providersQuery.isLoading}
              isFetching={providersQuery.isFetching}
              error={providersQuery.error}
              onRetry={() => void providersQuery.refetch()}
              skeleton={<ProvidersSkeleton />}
            >
              {providers.length === 0 ? (
                <Card>
                  <CardContent className='flex flex-col items-center justify-center gap-3 py-14 text-center'>
                    <div className='flex size-12 items-center justify-center rounded-xl bg-primary/10 text-primary'>
                      <Server className='size-6' />
                    </div>
                    <div className='space-y-1'>
                      <h3 className='text-sm font-semibold'>
                        {t('aiModels.emptyProvidersTitle')}
                      </h3>
                      <p className='max-w-md text-xs text-muted-foreground'>
                        {t('aiModels.emptyProvidersDesc')}
                      </p>
                    </div>
                    {canManage && (
                      <Button size='sm' onClick={openCreateProvider}>
                        <Plus className='size-4' />
                        {t('aiModels.addFirstProvider')}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              ) : (
                <SplitWorkspace
                  className='items-start lg:grid-cols-[16.5rem_minmax(0,1fr)] xl:grid-cols-[17rem_minmax(0,1fr)]'
                  asideClassName='space-y-2 p-3'
                  aside={
                    <>
                      <div className='flex items-center justify-between px-1'>
                        <h2 className='text-xs font-semibold tracking-wide text-muted-foreground uppercase tabular-nums'>
                          {t('aiModels.providerListHeading', {
                            count: providers.length,
                          })}
                        </h2>
                      </div>
                      <div className='space-y-1'>
                        {providers.map((prov) => {
                          const isSelected = prov.id === activeProvider?.id
                          const activeCount = (prov.models ?? []).filter(
                            (m) => m.enabled
                          ).length
                          return (
                            <button
                              key={prov.id}
                              type='button'
                              aria-current={isSelected ? 'true' : undefined}
                              onClick={() => setSelectedProviderId(prov.id)}
                              className={cn(
                                'flex w-full flex-col items-start gap-1 rounded-lg px-3 py-2.5 text-left transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                                isSelected
                                  ? 'bg-sidebar-active text-sidebar-active-foreground'
                                  : 'text-foreground hover:bg-accent/70'
                              )}
                            >
                              <div className='flex w-full items-center justify-between gap-2'>
                                <span className='truncate text-sm font-medium'>
                                  {prov.name}
                                </span>
                                <Badge
                                  variant={
                                    prov.enabled ? 'success' : 'secondary'
                                  }
                                  className='shrink-0 text-[10px]'
                                >
                                  {prov.enabled
                                    ? t('aiModels.enabledShort')
                                    : t('aiModels.disabledShort')}
                                </Badge>
                              </div>
                              <div className='flex w-full items-center justify-between gap-2 text-[11px] text-muted-foreground'>
                                <span className='truncate'>
                                  {PROTOCOL_I18N_KEY[prov.protocol]
                                    ? t(PROTOCOL_I18N_KEY[prov.protocol])
                                    : prov.protocol}
                                </span>
                                <span className='shrink-0 tabular-nums'>
                                  {t('aiModels.modelCountShort', {
                                    active: activeCount,
                                    total: prov.models?.length ?? 0,
                                  })}
                                </span>
                              </div>
                            </button>
                          )
                        })}
                      </div>
                    </>
                  }
                >
                  {activeProvider && (
                    <section className='min-w-0 space-y-4'>
                      <Card className='gap-3 px-5 py-4'>
                        <div className='flex flex-wrap items-start justify-between gap-3'>
                          <div className='min-w-0 space-y-1.5'>
                            <div className='flex flex-wrap items-center gap-2'>
                              <h2 className='text-base font-semibold text-foreground'>
                                {activeProvider.name}
                              </h2>
                              <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-muted-foreground'>
                                {activeProvider.code}
                              </code>
                              <Badge variant='outline' className='text-[11px]'>
                                {PROTOCOL_I18N_KEY[activeProvider.protocol]
                                  ? t(
                                      PROTOCOL_I18N_KEY[activeProvider.protocol]
                                    )
                                  : activeProvider.protocol}
                              </Badge>
                              <StatusBadge
                                status={
                                  activeProvider.enabled ? 'active' : 'disabled'
                                }
                                label={
                                  activeProvider.enabled
                                    ? t('aiModels.enabledLabel')
                                    : t('aiModels.disabledLabel')
                                }
                              />
                            </div>
                            {activeProvider.description && (
                              <p className='text-xs text-muted-foreground'>
                                {activeProvider.description}
                              </p>
                            )}
                            <div className='flex flex-wrap items-center gap-x-4 gap-y-1 pt-0.5 text-xs text-muted-foreground'>
                              <span className='truncate'>
                                {t('aiModels.baseUrlLabel')}
                                <code className='font-mono text-foreground'>
                                  {activeProvider.base_url ||
                                    'https://api.openai.com/v1'}
                                </code>
                              </span>
                              <span className='inline-flex items-center gap-1'>
                                <KeyRound className='size-3' />
                                {t('aiModels.apiKeyLabel')}
                                <code className='font-mono'>
                                  {activeProvider.api_key_mask ||
                                    t('aiModels.apiKeyUnconfigured')}
                                </code>
                              </span>
                              <span className='tabular-nums'>
                                {t('aiModels.defaultTimeoutLabel', {
                                  seconds: activeProvider.timeout_seconds,
                                })}
                              </span>
                            </div>
                          </div>

                          {canManage && (
                            <div className='flex shrink-0 flex-wrap items-center gap-2'>
                              <Switch
                                aria-label={t('aiModels.toggleProviderAria', {
                                  name: activeProvider.name,
                                })}
                                checked={activeProvider.enabled}
                                disabled={
                                  toggleProviderMut.isPending &&
                                  toggleProviderMut.variables?.provider.id ===
                                    activeProvider.id
                                }
                                onCheckedChange={(checked) =>
                                  toggleProviderMut.mutate({
                                    provider: activeProvider,
                                    enabled: checked,
                                  })
                                }
                              />
                              <Button
                                size='sm'
                                onClick={() => openCreateModel(activeProvider)}
                              >
                                <Plus className='size-3.5' />
                                {t('aiModels.addModel')}
                              </Button>
                              <RowActions
                                maxInline={1}
                                items={[
                                  {
                                    key: 'discover',
                                    label: t('aiModels.discoverModels'),
                                    icon: <Download className='size-3.5' />,
                                    onSelect: () =>
                                      openBatchDiscover(activeProvider),
                                  },
                                  {
                                    key: 'edit',
                                    label: t('aiModels.editProvider'),
                                    icon: <Pencil className='size-3.5' />,
                                    overflow: true,
                                    onSelect: () =>
                                      openEditProvider(activeProvider),
                                  },
                                  {
                                    key: 'delete',
                                    label: t('aiModels.deleteProvider'),
                                    icon: <Trash2 className='size-3.5' />,
                                    destructive: true,
                                    onSelect: () =>
                                      setDeletingProvider(activeProvider),
                                  },
                                ]}
                              />
                            </div>
                          )}
                        </div>
                      </Card>

                      {(activeProvider.models?.length ?? 0) === 0 ? (
                        <Card>
                          <CardContent className='flex flex-col items-center justify-center gap-2.5 py-10 text-center'>
                            <p className='text-sm font-medium text-foreground'>
                              {t('aiModels.emptyModelsTitle')}
                            </p>
                            <p className='text-xs text-muted-foreground'>
                              {t('aiModels.emptyModelsDesc')}
                            </p>
                            {canManage && (
                              <Button
                                size='sm'
                                variant='outline'
                                onClick={() => openCreateModel(activeProvider)}
                              >
                                <Plus className='size-3.5' />
                                {t('aiModels.addModelForProvider', {
                                  name: activeProvider.name,
                                })}
                              </Button>
                            )}
                          </CardContent>
                        </Card>
                      ) : (
                        <div className='grid gap-3'>
                          {activeProvider.models.map((item) => {
                            const testRes = testResults[item.id]
                            const isTesting =
                              testModelMut.isPending &&
                              testModelMut.variables === item.id
                            const isModelMutating =
                              quickToggleModelMut.isPending &&
                              quickToggleModelMut.variables?.model.id ===
                                item.id
                            const isDisabled =
                              !item.enabled || !activeProvider.enabled
                            return (
                              <Card
                                key={item.id}
                                className='gap-3 px-4 py-3.5 transition-colors'
                              >
                                <div className='flex flex-wrap items-start justify-between gap-3'>
                                  <div
                                    className={cn(
                                      'min-w-0 flex-1 space-y-1.5',
                                      isDisabled && 'opacity-70'
                                    )}
                                  >
                                    <div className='flex flex-wrap items-center gap-2'>
                                      <h3 className='text-sm font-semibold text-foreground'>
                                        {item.name}
                                      </h3>
                                      <code className='rounded bg-muted px-1.5 py-0.5 font-mono text-[11px] text-foreground'>
                                        {item.model}
                                      </code>
                                      {item.is_default && (
                                        <Badge
                                          variant='info'
                                          className='gap-1 text-[11px]'
                                        >
                                          <Star className='size-3 fill-current' />
                                          {t('aiModels.defaultPrimaryBadge')}
                                        </Badge>
                                      )}
                                      <Badge
                                        variant='outline'
                                        className='font-mono text-[11px] tabular-nums'
                                      >
                                        {t('aiModels.priorityBadge', {
                                          priority: item.priority,
                                        })}
                                      </Badge>
                                      <StatusBadge
                                        status={
                                          item.enabled ? 'active' : 'disabled'
                                        }
                                        label={
                                          item.enabled
                                            ? t('aiModels.enabledLabel')
                                            : t('aiModels.disabledLabel')
                                        }
                                      />
                                    </div>

                                    <div className='flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums'>
                                      <span>
                                        {t('aiModels.codeLabel')}
                                        <code className='font-mono'>
                                          {item.code}
                                        </code>
                                      </span>
                                      <span>
                                        {t('aiModels.inputLabel')}
                                        <strong className='font-medium text-foreground'>
                                          {formatContextWindow(
                                            item.max_input_tokens ||
                                              item.context_window
                                          )}
                                        </strong>
                                        {(item.max_tokens ||
                                          item.max_completion_tokens) && (
                                          <>
                                            {' · '}
                                            {t('aiModels.outputLabel')}
                                            <strong className='font-medium text-foreground'>
                                              {formatContextWindow(
                                                item.max_completion_tokens ||
                                                  item.max_tokens ||
                                                  0
                                              )}
                                            </strong>
                                          </>
                                        )}
                                        {' · '}
                                        {t('aiModels.totalWindowLabel', {
                                          window: formatContextWindow(
                                            item.context_window
                                          ),
                                        })}
                                        {' · '}
                                        {t('aiModels.historyLabel', {
                                          count: item.max_history_messages,
                                        })}
                                      </span>
                                      <span>
                                        {t('aiModels.timeoutLabel', {
                                          seconds: item.timeout_seconds,
                                        })}
                                      </span>
                                    </div>

                                    <div className='flex flex-wrap items-center gap-1.5 pt-0.5'>
                                      {item.supports_tools && (
                                        <Badge
                                          variant='secondary'
                                          className='gap-1 text-[11px]'
                                        >
                                          <Wrench className='size-3' />
                                          {t('aiModels.capTools')}
                                        </Badge>
                                      )}
                                      {item.supports_vision && (
                                        <Badge
                                          variant='secondary'
                                          className='gap-1 text-[11px]'
                                        >
                                          <Eye className='size-3' />
                                          {t('aiModels.capVision', {
                                            detail: item.image_detail,
                                          })}
                                        </Badge>
                                      )}
                                      {item.supports_reasoning && (
                                        <Badge
                                          variant='secondary'
                                          className='gap-1 text-[11px]'
                                        >
                                          <Brain className='size-3' />
                                          {t('aiModels.capReasoning')}
                                          {item.reasoning_effort
                                            ? ` · ${item.reasoning_effort}`
                                            : ''}
                                        </Badge>
                                      )}
                                      {item.temperature != null && (
                                        <Badge
                                          variant='outline'
                                          className='font-mono text-[11px] tabular-nums'
                                        >
                                          {t('aiModels.tempBadge', {
                                            value: item.temperature,
                                          })}
                                        </Badge>
                                      )}
                                      {item.top_p != null && (
                                        <Badge
                                          variant='outline'
                                          className='font-mono text-[11px] tabular-nums'
                                        >
                                          {t('aiModels.topPBadge', {
                                            value: item.top_p,
                                          })}
                                        </Badge>
                                      )}
                                      {item.max_tokens != null && (
                                        <Badge
                                          variant='outline'
                                          className='font-mono text-[11px] tabular-nums'
                                        >
                                          {t('aiModels.maxOutputBadge', {
                                            value: item.max_tokens,
                                          })}
                                        </Badge>
                                      )}
                                      {item.fallback_ids.length > 0 && (
                                        <Badge
                                          variant='outline'
                                          className='text-[11px] tabular-nums'
                                        >
                                          {t('aiModels.fallbackBadge', {
                                            count: item.fallback_ids.length,
                                          })}
                                        </Badge>
                                      )}
                                    </div>

                                    {testRes && (
                                      <div
                                        className={cn(
                                          'mt-1 inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs tabular-nums',
                                          testRes.ok
                                            ? 'border-success/30 bg-success/8 text-success'
                                            : 'border-destructive/30 bg-destructive/8 text-destructive'
                                        )}
                                      >
                                        {testRes.ok ? (
                                          <CheckCircle2 className='size-3.5 shrink-0' />
                                        ) : (
                                          <XCircle className='size-3.5 shrink-0' />
                                        )}
                                        <span>
                                          {testRes.ok
                                            ? t('aiModels.testOkText', {
                                                ms: testRes.latency_ms,
                                                reply: testRes.reply || 'OK',
                                              })
                                            : t('aiModels.testFailText', {
                                                ms: testRes.latency_ms,
                                                error: testRes.error || '',
                                              })}
                                        </span>
                                      </div>
                                    )}
                                  </div>

                                  {canManage && (
                                    <div className='flex shrink-0 flex-wrap items-center gap-1.5'>
                                      <Button
                                        size='sm'
                                        variant='outline'
                                        loading={isTesting}
                                        onClick={() =>
                                          testModelMut.mutate(item.id)
                                        }
                                      >
                                        {!isTesting && (
                                          <PlugZap className='size-3.5' />
                                        )}
                                        {t('aiModels.testBtn')}
                                      </Button>
                                      <Switch
                                        aria-label={t(
                                          'aiModels.toggleModelAria',
                                          { name: item.name }
                                        )}
                                        checked={item.enabled}
                                        disabled={isModelMutating}
                                        aria-busy={isModelMutating || undefined}
                                        onCheckedChange={(checked) =>
                                          quickToggleModelMut.mutate({
                                            model: item,
                                            patch: { enabled: checked },
                                          })
                                        }
                                      />
                                      <RowActions
                                        maxInline={1}
                                        items={[
                                          {
                                            key: 'edit',
                                            label: t('aiModels.editModel'),
                                            icon: (
                                              <Pencil className='size-3.5' />
                                            ),
                                            onSelect: () => openEditModel(item),
                                          },
                                          {
                                            key: 'default',
                                            label: t('aiModels.setDefault'),
                                            icon: <Star className='size-3.5' />,
                                            hidden:
                                              item.is_default || !item.enabled,
                                            disabled: isModelMutating,
                                            overflow: true,
                                            onSelect: () =>
                                              quickToggleModelMut.mutate({
                                                model: item,
                                                patch: { is_default: true },
                                              }),
                                          },
                                          {
                                            key: 'delete',
                                            label: t('aiModels.deleteModel'),
                                            icon: (
                                              <Trash2 className='size-3.5' />
                                            ),
                                            destructive: true,
                                            onSelect: () =>
                                              setDeletingModel(item),
                                          },
                                        ]}
                                      />
                                    </div>
                                  )}
                                </div>
                              </Card>
                            )
                          })}
                        </div>
                      )}
                    </section>
                  )}
                </SplitWorkspace>
              )}
            </QueryState>
          </TabsContent>

          <TabsContent value='tools'>
            <ToolPolicyPanel canManage={canManage} />
          </TabsContent>
        </Tabs>
      </Main>

      <ProviderDrawer
        open={providerDrawerOpen}
        onOpenChange={(open) => {
          setProviderDrawerOpen(open)
          if (!open) setEditingProvider(null)
        }}
        editingProvider={editingProvider}
        form={providerForm}
        onChange={setProviderForm}
        onSubmit={() => saveProviderMut.mutate()}
        isSaving={saveProviderMut.isPending}
        onDiscover={(payload) => discoverMut.mutate(payload)}
        isDiscovering={discoverMut.isPending}
        discoveredBaseUrl={discoveredBaseUrl}
        discoveredCount={discoveredModels.length}
      />

      <ModelDrawer
        open={modelDrawerOpen}
        onOpenChange={(open) => {
          setModelDrawerOpen(open)
          if (!open) setEditingModel(null)
        }}
        editingModel={editingModel}
        providers={providers}
        fallbackOptions={fallbackOptions}
        form={modelForm}
        onChange={setModelForm}
        onSubmit={() => saveModelMut.mutate()}
        isSaving={saveModelMut.isPending}
        discoveredModels={discoveredModels}
        onDiscoverProvider={(providerId) =>
          discoverMut.mutate({ provider_id: providerId })
        }
        isDiscovering={discoverMut.isPending}
        onApplyDiscovered={applyDiscoveredToForm}
      />

      <DiscoverModelsDrawer
        open={discoverDrawerOpen}
        onOpenChange={setDiscoverDrawerOpen}
        provider={discoverTargetProvider}
        discoveredModels={discoveredModels}
        discoveredBaseUrl={discoveredBaseUrl}
        search={discoverSearch}
        onSearchChange={setDiscoverSearch}
        onlyRecommended={discoverOnlyRecommended}
        onOnlyRecommendedChange={setDiscoverOnlyRecommended}
        selectedIds={selectedImportIds}
        onToggleSelect={(id, checked) =>
          setSelectedImportIds((prev) =>
            checked ? [...prev, id] : prev.filter((item) => item !== id)
          )
        }
        isDiscovering={discoverMut.isPending}
        discoverError={
          discoverMut.isError
            ? discoverMut.error instanceof Error
              ? discoverMut.error
              : new Error(t('aiModels.discoverErrorFallback'))
            : null
        }
        onRefetch={() =>
          discoverTargetProvider &&
          discoverMut.mutate({ provider_id: discoverTargetProvider.id })
        }
        isImporting={isImportingBatch}
        onImport={() => void handleBatchImport()}
      />

      <ConfirmDialog
        open={!!deletingProvider}
        onOpenChange={(open) => !open && setDeletingProvider(null)}
        destructive
        title={t('aiModels.deleteProviderTitle')}
        desc={t('aiModels.deleteProviderDesc', {
          name: deletingProvider?.name ?? '',
          count: deletingProvider?.models?.length ?? 0,
        })}
        cancelBtnText={t('common.cancel')}
        confirmText={t('aiModels.confirmDeleteBtn')}
        isLoading={deleteProviderMut.isPending}
        handleConfirm={() => {
          if (deletingProvider) deleteProviderMut.mutate(deletingProvider.id)
        }}
      />

      <ConfirmDialog
        open={!!deletingModel}
        onOpenChange={(open) => !open && setDeletingModel(null)}
        destructive
        title={t('aiModels.deleteModelTitle')}
        desc={t('aiModels.deleteModelDesc', {
          name: deletingModel?.name ?? '',
          model: deletingModel?.model ?? '',
        })}
        cancelBtnText={t('common.cancel')}
        confirmText={t('aiModels.confirmDeleteBtn')}
        isLoading={deleteModelMut.isPending}
        handleConfirm={() => {
          if (deletingModel) deleteModelMut.mutate(deletingModel.id)
        }}
      />
    </>
  )
}
