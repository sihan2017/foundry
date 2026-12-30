import { useRef, useState } from 'react'
import { useI18n } from '@/i18n'
import { RefreshCw } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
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
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import { DetailDrawer } from '@/components/workspace/detail-drawer'
import {
  formatContextWindow,
  type AgentModelProfile,
  type AgentModelProvider,
  type DiscoveredModel,
  type ModelFormState,
} from './model-settings-types'

interface ModelDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingModel: AgentModelProfile | null
  providers: AgentModelProvider[]
  fallbackOptions: AgentModelProfile[]
  form: ModelFormState
  onChange: (next: ModelFormState) => void
  onSubmit: () => void
  isSaving: boolean
  discoveredModels: DiscoveredModel[]
  onDiscoverProvider: (providerId: string) => void
  isDiscovering: boolean
  onApplyDiscovered: (dm: DiscoveredModel) => void
}

export function ModelDrawer({
  open,
  onOpenChange,
  editingModel,
  providers,
  fallbackOptions,
  form,
  onChange,
  onSubmit,
  isSaving,
  discoveredModels,
  onDiscoverProvider,
  isDiscovering,
  onApplyDiscovered,
}: ModelDrawerProps) {
  const { t } = useI18n()
  const [modelTab, setModelTab] = useState<'basic' | 'capabilities' | 'params'>(
    'basic'
  )
  const [extraFieldsError, setExtraFieldsError] = useState('')
  const extraFieldsRef = useRef<HTMLTextAreaElement>(null)

  const submitDisabled =
    !form.provider_id ||
    !form.name.trim() ||
    !form.model.trim() ||
    (!editingModel && !form.code.trim())

  const handleClose = (nextOpen: boolean) => {
    if (!nextOpen && isSaving) return
    if (!nextOpen) {
      setModelTab('basic')
      setExtraFieldsError('')
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = () => {
    if (isSaving || submitDisabled) return
    const rawExtra = form.extra_fields_json.trim()
    if (rawExtra) {
      try {
        const parsed: unknown = JSON.parse(rawExtra)
        if (
          typeof parsed !== 'object' ||
          parsed === null ||
          Array.isArray(parsed)
        ) {
          setExtraFieldsError(t('aiModels.extraFieldsNotObject'))
          setModelTab('params')
          window.requestAnimationFrame(() => extraFieldsRef.current?.focus())
          return
        }
      } catch (e) {
        setExtraFieldsError(
          t('aiModels.extraFieldsSyntaxError', {
            error: e instanceof Error ? e.message : '',
          })
        )
        setModelTab('params')
        window.requestAnimationFrame(() => extraFieldsRef.current?.focus())
        return
      }
    }
    setExtraFieldsError('')
    onSubmit()
  }

  return (
    <DetailDrawer
      open={open}
      onOpenChange={handleClose}
      title={
        editingModel
          ? t('aiModels.modelDrawerEditTitle', { name: editingModel.name })
          : t('aiModels.modelDrawerCreateTitle')
      }
      description={t('aiModels.modelDrawerDesc')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            onClick={() => handleClose(false)}
            disabled={isSaving}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='model-settings-form'
            loading={isSaving}
            disabled={submitDisabled}
          >
            {t('aiModels.saveModel')}
          </Button>
        </>
      }
    >
      <form
        id='model-settings-form'
        onSubmit={(e) => {
          e.preventDefault()
          handleSubmit()
        }}
      >
        <Tabs
          value={modelTab}
          onValueChange={(v) =>
            setModelTab(v as 'basic' | 'capabilities' | 'params')
          }
          className='space-y-4'
        >
          <TabsList className='grid w-full grid-cols-3'>
            <TabsTrigger value='basic'>{t('aiModels.modelTabBasic')}</TabsTrigger>
            <TabsTrigger value='capabilities'>
              {t('aiModels.modelTabCapabilities')}
            </TabsTrigger>
            <TabsTrigger value='params'>
              {t('aiModels.modelTabParams')}
            </TabsTrigger>
          </TabsList>

          {/* Tab 1: Basic & Fallback Routing */}
          <TabsContent value='basic' className='space-y-3.5'>
            <div className='space-y-1.5'>
              <Label>{t('aiModels.ownerProviderLabel')}</Label>
              <Select
                value={form.provider_id}
                onValueChange={(v) => onChange({ ...form, provider_id: v })}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t('aiModels.ownerProviderPlaceholder')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {providers.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name} ({p.code})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-display-name'>
                  {t('aiModels.displayNameLabel')}
                </Label>
                <Input
                  id='model-display-name'
                  value={form.name}
                  onChange={(e) => onChange({ ...form, name: e.target.value })}
                  placeholder={t('aiModels.displayNamePlaceholder')}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='model-code'>
                  {t('aiModels.modelCodeLabel')}
                </Label>
                <Input
                  id='model-code'
                  value={form.code}
                  disabled={!!editingModel}
                  onChange={(e) => onChange({ ...form, code: e.target.value })}
                  placeholder={t('aiModels.modelCodePlaceholder')}
                  className='font-mono'
                />
              </div>
            </div>

            <div className='space-y-1.5'>
              <div className='flex items-center justify-between gap-2'>
                <Label htmlFor='model-id'>{t('aiModels.modelIdLabel')}</Label>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  className='h-6 gap-1 px-2 text-[11px] text-primary'
                  loading={isDiscovering}
                  disabled={!form.provider_id}
                  onClick={() => onDiscoverProvider(form.provider_id)}
                >
                  {!isDiscovering && <RefreshCw className='size-3' />}
                  {t('aiModels.autoDiscoverBtn')}
                </Button>
              </div>
              <Input
                id='model-id'
                value={form.model}
                onChange={(e) => onChange({ ...form, model: e.target.value })}
                placeholder={t('aiModels.modelIdPlaceholder')}
                className='font-mono'
              />
              {discoveredModels.length > 0 && open && (
                <Select
                  onValueChange={(id) => {
                    const hit = discoveredModels.find((d) => d.id === id)
                    if (hit) onApplyDiscovered(hit)
                  }}
                >
                  <SelectTrigger className='h-8 w-full min-w-0 text-xs'>
                    <SelectValue
                      placeholder={t('aiModels.pickDiscoveredPlaceholder', {
                        count: discoveredModels.length,
                      })}
                    />
                  </SelectTrigger>
                  <SelectContent className='max-h-64'>
                    {discoveredModels.map((dm) => (
                      <SelectItem key={dm.id} value={dm.id}>
                        <span className='inline-flex items-center gap-1.5 text-xs'>
                          <span className='font-mono'>{dm.id}</span>
                          <span className='text-[10px] text-muted-foreground tabular-nums'>
                            [{formatContextWindow(dm.context_window)}
                            {dm.supports_vision
                              ? ` · ${t('aiModels.tagVisionShort')}`
                              : ''}
                            {dm.supports_reasoning
                              ? ` · ${t('aiModels.tagReasoningShort')}`
                              : ''}
                            ]
                          </span>
                        </span>
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>

            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-priority'>
                  {t('aiModels.priorityFieldLabel')}
                </Label>
                <Input
                  id='model-priority'
                  type='number'
                  min={0}
                  value={form.priority}
                  onChange={(e) =>
                    onChange({ ...form, priority: e.target.value })
                  }
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='model-timeout'>
                  {t('aiModels.timeoutOverrideLabel')}
                </Label>
                <Input
                  id='model-timeout'
                  type='number'
                  min={5}
                  max={600}
                  value={form.timeout_seconds}
                  onChange={(e) =>
                    onChange({ ...form, timeout_seconds: e.target.value })
                  }
                  placeholder={t('aiModels.timeoutOverridePlaceholder')}
                />
              </div>
            </div>

            <div className='grid gap-2 rounded-lg border border-border bg-muted/35 p-3 sm:grid-cols-2'>
              <label className='flex items-center justify-between gap-2 text-xs'>
                <span className='font-medium'>
                  {t('aiModels.enableModelLabel')}
                </span>
                <Switch
                  checked={form.enabled}
                  onCheckedChange={(v) => onChange({ ...form, enabled: v })}
                />
              </label>
              <label className='flex items-center justify-between gap-2 text-xs'>
                <span className='font-medium'>
                  {t('aiModels.setGlobalDefaultLabel')}
                </span>
                <Switch
                  checked={form.is_default}
                  onCheckedChange={(v) => onChange({ ...form, is_default: v })}
                />
              </label>
            </div>

            <div className='space-y-1.5'>
              <Label>{t('aiModels.fallbackFieldLabel')}</Label>
              <p className='text-[11px] text-muted-foreground'>
                {t('aiModels.fallbackFieldHint')}
              </p>
              {fallbackOptions.length === 0 ? (
                <div className='rounded-md border border-dashed border-border p-2.5 text-xs text-muted-foreground'>
                  {t('aiModels.fallbackEmptyHint')}
                </div>
              ) : (
                <div className='max-h-40 space-y-1 overflow-y-auto overscroll-contain rounded-lg border border-border p-2'>
                  {fallbackOptions.map((opt) => {
                    const checked = form.fallback_ids.includes(opt.id)
                    return (
                      <label
                        key={opt.id}
                        className='flex cursor-pointer items-center justify-between gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/50'
                      >
                        <span className='flex min-w-0 items-center gap-2'>
                          <Checkbox
                            checked={checked}
                            onCheckedChange={(val) => {
                              const next = val
                                ? [...form.fallback_ids, opt.id]
                                : form.fallback_ids.filter(
                                    (id) => id !== opt.id
                                  )
                              onChange({ ...form, fallback_ids: next })
                            }}
                          />
                          <span className='truncate font-medium'>
                            {opt.provider_name
                              ? `${opt.provider_name} · `
                              : ''}
                            {opt.name}
                          </span>
                          <code className='shrink-0 font-mono text-[11px] text-muted-foreground'>
                            {opt.model}
                          </code>
                        </span>
                        <Badge
                          variant='outline'
                          className='shrink-0 font-mono text-[10px] tabular-nums'
                        >
                          P{opt.priority}
                        </Badge>
                      </label>
                    )
                  })}
                </div>
              )}
            </div>
          </TabsContent>

          {/* Tab 2: Limits & Capabilities */}
          <TabsContent value='capabilities' className='space-y-3.5'>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-max-input'>
                  {t('aiModels.maxInputLabel')}
                </Label>
                <Input
                  id='model-max-input'
                  type='number'
                  min={1024}
                  value={form.max_input_tokens}
                  onChange={(e) =>
                    onChange({ ...form, max_input_tokens: e.target.value })
                  }
                  placeholder={
                    form.context_window || t('aiModels.maxInputPlaceholder')
                  }
                />
                <p className='text-[11px] text-muted-foreground'>
                  {t('aiModels.maxInputHint')}
                </p>
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='model-max-tokens'>
                  {t('aiModels.maxOutputLabel')}
                </Label>
                <Input
                  id='model-max-tokens'
                  type='number'
                  min={1}
                  value={form.max_tokens}
                  onChange={(e) =>
                    onChange({ ...form, max_tokens: e.target.value })
                  }
                  placeholder={t('aiModels.maxOutputPlaceholder')}
                />
                <p className='text-[11px] text-muted-foreground'>
                  {t('aiModels.maxOutputHint')}
                </p>
              </div>
            </div>

            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-max-completion'>
                  {t('aiModels.maxCompletionLabel')}
                </Label>
                <Input
                  id='model-max-completion'
                  type='number'
                  min={1}
                  value={form.max_completion_tokens}
                  onChange={(e) =>
                    onChange({
                      ...form,
                      max_completion_tokens: e.target.value,
                    })
                  }
                  placeholder={t('aiModels.maxCompletionPlaceholder')}
                />
              </div>
              <div className='space-y-1.5'>
                <Label>{t('aiModels.reasoningEffortLabel')}</Label>
                <Select
                  value={form.reasoning_effort || '__none__'}
                  onValueChange={(v) =>
                    onChange({
                      ...form,
                      reasoning_effort:
                        v === '__none__'
                          ? ''
                          : (v as ModelFormState['reasoning_effort']),
                    })
                  }
                >
                  <SelectTrigger className='w-full'>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='__none__'>
                      {t('aiModels.reasoningEffortNone')}
                    </SelectItem>
                    <SelectItem value='low'>
                      {t('aiModels.reasoningEffortLow')}
                    </SelectItem>
                    <SelectItem value='medium'>
                      {t('aiModels.reasoningEffortMedium')}
                    </SelectItem>
                    <SelectItem value='high'>
                      {t('aiModels.reasoningEffortHigh')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-ctx-window'>
                  {t('aiModels.contextWindowLabel')}
                </Label>
                <Input
                  id='model-ctx-window'
                  type='number'
                  min={2048}
                  value={form.context_window}
                  onChange={(e) =>
                    onChange({ ...form, context_window: e.target.value })
                  }
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='model-max-history'>
                  {t('aiModels.maxHistoryLabel')}
                </Label>
                <Input
                  id='model-max-history'
                  type='number'
                  min={2}
                  max={200}
                  value={form.max_history_messages}
                  onChange={(e) =>
                    onChange({ ...form, max_history_messages: e.target.value })
                  }
                />
              </div>
            </div>

            <div className='space-y-2.5 rounded-lg border border-border bg-muted/30 p-3.5'>
              <label className='flex items-center justify-between gap-3 text-xs'>
                <div>
                  <div className='font-medium'>{t('aiModels.visionTitle')}</div>
                  <div className='text-[11px] text-muted-foreground'>
                    {t('aiModels.visionHint')}
                  </div>
                </div>
                <Switch
                  checked={form.supports_vision}
                  onCheckedChange={(v) =>
                    onChange({ ...form, supports_vision: v })
                  }
                />
              </label>

              {form.supports_vision && (
                <div className='space-y-1.5 border-t border-border pt-2.5'>
                  <Label className='text-xs'>
                    {t('aiModels.imageDetailLabel')}
                  </Label>
                  <Select
                    value={form.image_detail}
                    onValueChange={(v) =>
                      onChange({
                        ...form,
                        image_detail: v as ModelFormState['image_detail'],
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='auto'>
                        {t('aiModels.imageDetailAuto')}
                      </SelectItem>
                      <SelectItem value='high'>
                        {t('aiModels.imageDetailHigh')}
                      </SelectItem>
                      <SelectItem value='low'>
                        {t('aiModels.imageDetailLow')}
                      </SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <div className='space-y-2.5 rounded-lg border border-border bg-muted/30 p-3.5'>
              <label className='flex items-center justify-between gap-3 text-xs'>
                <div>
                  <div className='font-medium'>{t('aiModels.toolsTitle')}</div>
                  <div className='text-[11px] text-muted-foreground'>
                    {t('aiModels.toolsHint')}
                  </div>
                </div>
                <Switch
                  checked={form.supports_tools}
                  onCheckedChange={(v) =>
                    onChange({ ...form, supports_tools: v })
                  }
                />
              </label>

              <label className='flex items-center justify-between gap-3 border-t border-border pt-2.5 text-xs'>
                <div>
                  <div className='font-medium'>
                    {t('aiModels.reasoningTitle')}
                  </div>
                  <div className='text-[11px] text-muted-foreground'>
                    {t('aiModels.reasoningHint')}
                  </div>
                </div>
                <Switch
                  checked={form.supports_reasoning}
                  onCheckedChange={(v) =>
                    onChange({ ...form, supports_reasoning: v })
                  }
                />
              </label>
            </div>
          </TabsContent>

          {/* Tab 3: Sampling & Advanced */}
          <TabsContent value='params' className='space-y-3.5'>
            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-temp'>{t('aiModels.tempLabel')}</Label>
                <Input
                  id='model-temp'
                  type='number'
                  step='0.1'
                  min={0}
                  max={2}
                  value={form.temperature}
                  onChange={(e) =>
                    onChange({ ...form, temperature: e.target.value })
                  }
                  placeholder={t('aiModels.tempPlaceholder')}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='model-top-p'>{t('aiModels.topPLabel')}</Label>
                <Input
                  id='model-top-p'
                  type='number'
                  step='0.05'
                  min={0}
                  max={1}
                  value={form.top_p}
                  onChange={(e) => onChange({ ...form, top_p: e.target.value })}
                  placeholder={t('aiModels.tempPlaceholder')}
                />
              </div>
            </div>

            <div className='grid gap-3 sm:grid-cols-2'>
              <div className='space-y-1.5'>
                <Label htmlFor='model-presence'>
                  {t('aiModels.presencePenaltyLabel')}
                </Label>
                <Input
                  id='model-presence'
                  type='number'
                  step='0.1'
                  min={-2}
                  max={2}
                  value={form.presence_penalty}
                  onChange={(e) =>
                    onChange({ ...form, presence_penalty: e.target.value })
                  }
                  placeholder={t('aiModels.leaveBlank')}
                />
              </div>
              <div className='space-y-1.5'>
                <Label htmlFor='model-frequency'>
                  {t('aiModels.frequencyPenaltyLabel')}
                </Label>
                <Input
                  id='model-frequency'
                  type='number'
                  step='0.1'
                  min={-2}
                  max={2}
                  value={form.frequency_penalty}
                  onChange={(e) =>
                    onChange({ ...form, frequency_penalty: e.target.value })
                  }
                  placeholder={t('aiModels.leaveBlank')}
                />
              </div>
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='model-seed'>{t('aiModels.seedLabel')}</Label>
              <Input
                id='model-seed'
                type='number'
                value={form.seed}
                onChange={(e) => onChange({ ...form, seed: e.target.value })}
                placeholder={t('aiModels.seedPlaceholder')}
              />
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='model-stop'>{t('aiModels.stopSeqLabel')}</Label>
              <Input
                id='model-stop'
                value={form.stop_sequences}
                onChange={(e) =>
                  onChange({ ...form, stop_sequences: e.target.value })
                }
                placeholder={t('aiModels.stopSeqPlaceholder')}
                className='font-mono'
              />
            </div>

            <div className='space-y-1.5'>
              <Label htmlFor='model-extra-fields'>
                {t('aiModels.extraFieldsLabel')}
              </Label>
              <Textarea
                ref={extraFieldsRef}
                id='model-extra-fields'
                rows={4}
                value={form.extra_fields_json}
                aria-invalid={!!extraFieldsError}
                onChange={(e) => {
                  onChange({ ...form, extra_fields_json: e.target.value })
                  if (extraFieldsError) setExtraFieldsError('')
                }}
                onKeyDown={(e) => {
                  if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                    e.preventDefault()
                    handleSubmit()
                  }
                }}
                placeholder={t('aiModels.extraFieldsPlaceholder')}
                className='font-mono text-xs'
              />
              {extraFieldsError ? (
                <p className='text-xs text-destructive'>{extraFieldsError}</p>
              ) : (
                <p className='text-[11px] text-muted-foreground'>
                  {t('aiModels.extraFieldsHint')}
                </p>
              )}
            </div>
          </TabsContent>
        </Tabs>
      </form>
    </DetailDrawer>
  )
}
