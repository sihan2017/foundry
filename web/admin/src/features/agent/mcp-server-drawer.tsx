import { useState } from 'react'
import { useI18n } from '@/i18n'
import { toast } from 'sonner'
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
import { DetailDrawer } from '@/components/workspace'
import type { AIMCPServer } from './ai-config-types'

export interface MCPServerFormPayload {
  code: string
  name: string
  endpoint_url: string
  auth_type: 'none' | 'bearer' | 'api_key'
  auth_header: string
  secret: string
  enabled: boolean
}

interface MCPServerDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  server: AIMCPServer | null
  saving: boolean
  onSubmit: (payload: MCPServerFormPayload) => void
}

export function MCPServerDrawer({
  open,
  onOpenChange,
  server,
  saving,
  onSubmit,
}: MCPServerDrawerProps) {
  const { t } = useI18n()
  const [code, setCode] = useState(() => server?.code ?? '')
  const [name, setName] = useState(() => server?.name ?? '')
  const [endpointUrl, setEndpointUrl] = useState(
    () => server?.endpoint_url ?? ''
  )
  const [authType, setAuthType] = useState<'none' | 'bearer' | 'api_key'>(
    () => server?.auth_type ?? 'none'
  )
  const [authHeader, setAuthHeader] = useState(() => server?.auth_header ?? '')
  // Never prefill credentials; blank input means keep existing encrypted secret.
  const [secret, setSecret] = useState('')
  const [enabled, setEnabled] = useState(() => server?.enabled ?? true)

  const handleAuthTypeChange = (value: string) => {
    const next = value as 'none' | 'bearer' | 'api_key'
    setAuthType(next)
    if (next === 'bearer') setAuthHeader('Authorization')
    else if (next === 'api_key') setAuthHeader('X-API-Key')
    else setAuthHeader('')
  }

  const handleSubmit = () => {
    if (!name.trim() || !endpointUrl.trim()) {
      toast.error(t('common.requiredFields'))
      return
    }
    if (!server && !/^[a-z][a-z0-9_-]{1,63}$/.test(code.trim())) {
      toast.error(t('aiConfig.codeInvalid'))
      return
    }
    if (!/^https?:\/\/[^\s]+/i.test(endpointUrl.trim())) {
      toast.error(t('aiConfig.invalidEndpoint'))
      return
    }
    onSubmit({
      code: code.trim(),
      name: name.trim(),
      endpoint_url: endpointUrl.trim(),
      auth_type: authType,
      auth_header: authType === 'none' ? '' : authHeader.trim(),
      secret: authType === 'none' ? '' : secret.trim(),
      enabled,
    })
  }

  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={server ? t('aiConfig.editServer') : t('aiConfig.createServer')}
      description={t('aiConfig.serverDrawerDesc')}
      footer={
        <>
          <Button variant='outline' onClick={() => onOpenChange(false)}>
            {t('common.cancel')}
          </Button>
          <Button loading={saving} onClick={handleSubmit}>
            {t('common.save')}
          </Button>
        </>
      }
    >
      <div className='space-y-4'>
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label htmlFor='mcp-code'>{t('aiConfig.code')}</Label>
            <Input
              id='mcp-code'
              value={code}
              disabled={!!server}
              placeholder='erp_mcp'
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='mcp-name'>{t('aiConfig.name')}</Label>
            <Input
              id='mcp-name'
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='mcp-url'>{t('aiConfig.endpointUrl')}</Label>
          <Input
            id='mcp-url'
            className='font-mono text-xs'
            placeholder='https://mcp.example.com/mcp'
            value={endpointUrl}
            onChange={(e) => setEndpointUrl(e.target.value)}
          />
          <p className='text-xs text-muted-foreground'>
            {t('aiConfig.endpointHint')}
          </p>
        </div>

        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label>{t('aiConfig.authType')}</Label>
            <Select value={authType} onValueChange={handleAuthTypeChange}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='none'>{t('aiConfig.authNone')}</SelectItem>
                <SelectItem value='bearer'>Bearer Token</SelectItem>
                <SelectItem value='api_key'>API Key</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {authType !== 'none' ? (
            <div className='space-y-1.5'>
              <Label htmlFor='mcp-header'>{t('aiConfig.authHeader')}</Label>
              <Input
                id='mcp-header'
                className='font-mono text-xs'
                value={authHeader}
                onChange={(e) => setAuthHeader(e.target.value)}
              />
            </div>
          ) : null}
        </div>

        {authType !== 'none' ? (
          <div className='space-y-1.5'>
            <Label htmlFor='mcp-secret'>{t('aiConfig.secretLabel')}</Label>
            <Input
              id='mcp-secret'
              type='password'
              autoComplete='new-password'
              className='font-mono text-xs'
              placeholder={
                server?.has_secret
                  ? t('aiConfig.secretKeepPlaceholder')
                  : t('aiConfig.secretPlaceholder')
              }
              value={secret}
              onChange={(e) => setSecret(e.target.value)}
            />
            <p className='text-xs text-muted-foreground'>
              {t('aiConfig.secretEncryptNote')}
            </p>
          </div>
        ) : null}

        <div className='flex items-center justify-between rounded-md border border-border px-3 py-2.5'>
          <Label htmlFor='mcp-enabled'>{t('aiConfig.enabled')}</Label>
          <Switch
            id='mcp-enabled'
            checked={enabled}
            onCheckedChange={setEnabled}
          />
        </div>
      </div>
    </DetailDrawer>
  )
}
