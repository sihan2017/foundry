import { useI18n } from '@/i18n'
import { RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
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
import { PasswordInput } from '@/components/password-input'
import { DetailDrawer } from '@/components/workspace/detail-drawer'
import type {
  AgentModelProvider,
  DiscoverModelsPayload,
  ProviderFormState,
} from './model-settings-types'

interface ProviderDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingProvider: AgentModelProvider | null
  form: ProviderFormState
  onChange: (next: ProviderFormState) => void
  onSubmit: () => void
  isSaving: boolean
  onDiscover: (payload: DiscoverModelsPayload) => void
  isDiscovering: boolean
  discoveredBaseUrl: string
  discoveredCount: number
}

export function ProviderDrawer({
  open,
  onOpenChange,
  editingProvider,
  form,
  onChange,
  onSubmit,
  isSaving,
  onDiscover,
  isDiscovering,
  discoveredBaseUrl,
  discoveredCount,
}: ProviderDrawerProps) {
  const { t } = useI18n()
  const submitDisabled =
    !editingProvider && (!form.code.trim() || !form.api_key.trim())

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isSaving) return
        onOpenChange(nextOpen)
      }}
      title={
        editingProvider
          ? t('aiModels.providerDrawerEditTitle', {
              name: editingProvider.name,
            })
          : t('aiModels.providerDrawerCreateTitle')
      }
      description={t('aiModels.providerDrawerDesc')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
            disabled={isSaving}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='provider-settings-form'
            loading={isSaving}
            disabled={submitDisabled}
          >
            {t('aiModels.saveProvider')}
          </Button>
        </>
      }
    >
      <form
        id='provider-settings-form'
        className='space-y-3.5'
        onSubmit={(e) => {
          e.preventDefault()
          if (isSaving || submitDisabled) return
          onSubmit()
        }}
      >
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='min-w-0 space-y-1.5'>
            <Label htmlFor='provider-code'>
              {t('aiModels.providerCodeLabel')}
            </Label>
            <Input
              id='provider-code'
              value={form.code}
              disabled={!!editingProvider}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
              placeholder={t('aiModels.providerCodePlaceholder')}
              className='font-mono'
            />
          </div>
          <div className='min-w-0 space-y-1.5'>
            <Label htmlFor='provider-name'>
              {t('aiModels.providerNameLabel')}
            </Label>
            <Input
              id='provider-name'
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
              placeholder={
                form.code.trim() || t('aiModels.providerNamePlaceholder')
              }
            />
          </div>
        </div>

        <div className='grid gap-3 sm:grid-cols-[minmax(0,1fr)_7.5rem]'>
          <div className='min-w-0 space-y-1.5'>
            <Label>{t('aiModels.protocolLabel')}</Label>
            <Select
              value={form.protocol}
              onValueChange={(v) =>
                onChange({
                  ...form,
                  protocol: v as ProviderFormState['protocol'],
                })
              }
            >
              <SelectTrigger className='w-full min-w-0 truncate'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='openai_compatible'>
                  {t('aiModels.protocolOpenaiCompatOption')}
                </SelectItem>
                <SelectItem value='openai'>
                  {t('aiModels.protocolOpenai')}
                </SelectItem>
                <SelectItem value='azure_openai'>
                  {t('aiModels.protocolAzure')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className='min-w-0 space-y-1.5'>
            <Label htmlFor='provider-timeout'>
              {t('aiModels.timeoutSecondsLabel')}
            </Label>
            <Input
              id='provider-timeout'
              type='number'
              min={5}
              max={600}
              value={form.timeout_seconds}
              onChange={(e) =>
                onChange({ ...form, timeout_seconds: e.target.value })
              }
            />
          </div>
        </div>

        <div className='space-y-1.5'>
          <div className='flex items-center justify-between gap-2'>
            <Label htmlFor='provider-base-url'>
              {t('aiModels.baseUrlFieldLabel')}
            </Label>
            <span className='text-[11px] text-muted-foreground'>
              {t('aiModels.baseUrlHint')}
            </span>
          </div>
          <div className='flex items-center gap-2'>
            <Input
              id='provider-base-url'
              value={form.base_url}
              onChange={(e) => onChange({ ...form, base_url: e.target.value })}
              placeholder='https://llm.example.com / https://api.openai.com/v1'
              className='min-w-0 flex-1 font-mono'
            />
            <Button
              type='button'
              size='sm'
              variant='outline'
              className='h-9 shrink-0'
              loading={isDiscovering}
              disabled={!form.api_key.trim() && !editingProvider}
              onClick={() =>
                onDiscover({
                  provider_id: editingProvider?.id,
                  protocol: form.protocol,
                  base_url: form.base_url,
                  api_key: form.api_key,
                  api_version: form.api_version,
                  by_azure: form.protocol === 'azure_openai',
                })
              }
            >
              {!isDiscovering && <RefreshCw className='size-3.5' />}
              {t('aiModels.probeBtn')}
            </Button>
          </div>
          {discoveredBaseUrl && open && (
            <p className='text-[11px] text-success tabular-nums'>
              {t('aiModels.probedEndpointHint')}
              <code className='font-mono'>{discoveredBaseUrl}</code>
              {t('aiModels.probedCountHint', { count: discoveredCount })}
            </p>
          )}
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='provider-api-key'>
            {t('aiModels.apiKeyFieldLabel')}
            {editingProvider ? t('aiModels.apiKeyKeepHint') : ' *'}
          </Label>
          <PasswordInput
            id='provider-api-key'
            autoComplete='new-password'
            value={form.api_key}
            onChange={(e) => onChange({ ...form, api_key: e.target.value })}
            placeholder={
              editingProvider?.api_key_mask
                ? t('aiModels.apiKeyEncryptedPlaceholder', {
                    mask: editingProvider.api_key_mask,
                  })
                : 'sk-...'
            }
            className='font-mono'
          />
        </div>

        {form.protocol === 'azure_openai' && (
          <div className='space-y-1.5'>
            <Label htmlFor='provider-api-version'>
              {t('aiModels.azureApiVersionLabel')}
            </Label>
            <Input
              id='provider-api-version'
              value={form.api_version}
              onChange={(e) =>
                onChange({ ...form, api_version: e.target.value })
              }
              placeholder={t('aiModels.azureApiVersionPlaceholder')}
              className='font-mono'
            />
          </div>
        )}

        <div className='space-y-1.5'>
          <Label htmlFor='provider-desc'>{t('aiModels.remarkLabel')}</Label>
          <Input
            id='provider-desc'
            value={form.description}
            onChange={(e) =>
              onChange({ ...form, description: e.target.value })
            }
            placeholder={t('aiModels.remarkPlaceholder')}
          />
        </div>

        <label className='flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/35 p-3 text-xs'>
          <div>
            <div className='font-medium'>{t('aiModels.enableProviderTitle')}</div>
            <div className='text-[11px] text-muted-foreground'>
              {t('aiModels.enableProviderHint')}
            </div>
          </div>
          <Switch
            checked={form.enabled}
            onCheckedChange={(v) => onChange({ ...form, enabled: v })}
          />
        </label>
      </form>
    </DetailDrawer>
  )
}
