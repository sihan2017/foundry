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
import { Textarea } from '@/components/ui/textarea'
import { DetailDrawer } from '@/components/workspace'
import type { AIMCPServer } from './ai-config-types'

export interface MCPToolCreatePayload {
  server_id: string
  tool_name: string
  description: string
  risk_level: 'read' | 'confirm'
  input_schema_json?: Record<string, unknown>
  enabled: boolean
}

interface MCPToolDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  servers: AIMCPServer[]
  defaultServerId?: string
  saving: boolean
  onSubmit: (payload: MCPToolCreatePayload) => void
}

export function MCPToolDrawer({
  open,
  onOpenChange,
  servers,
  defaultServerId,
  saving,
  onSubmit,
}: MCPToolDrawerProps) {
  const { t } = useI18n()
  const [serverId, setServerId] = useState(
    () => defaultServerId ?? servers[0]?.id ?? ''
  )
  const [toolName, setToolName] = useState('')
  const [description, setDescription] = useState('')
  const [riskLevel, setRiskLevel] = useState<'read' | 'confirm'>('read')
  const [schemaText, setSchemaText] = useState('')
  const [enabled, setEnabled] = useState(true)

  const handleSubmit = () => {
    if (!serverId || !toolName.trim()) {
      toast.error(t('common.requiredFields'))
      return
    }
    let schema: Record<string, unknown> | undefined
    if (schemaText.trim()) {
      try {
        const parsed: unknown = JSON.parse(schemaText)
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
          throw new Error('not object')
        }
        schema = parsed as Record<string, unknown>
      } catch {
        toast.error(t('aiConfig.invalidSchemaJson'))
        return
      }
    }
    onSubmit({
      server_id: serverId,
      tool_name: toolName.trim(),
      description: description.trim(),
      risk_level: riskLevel,
      input_schema_json: schema,
      enabled,
    })
  }

  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={t('aiConfig.manualToolTitle')}
      description={t('aiConfig.manualToolDesc')}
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
        <div className='space-y-1.5'>
          <Label>{t('aiConfig.belongServer')}</Label>
          <Select value={serverId} onValueChange={setServerId}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {servers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='mcp-tool-name'>{t('aiConfig.toolName')}</Label>
          <Input
            id='mcp-tool-name'
            className='font-mono text-xs'
            placeholder='search_orders'
            value={toolName}
            onChange={(e) => setToolName(e.target.value)}
          />
          <p className='text-xs text-muted-foreground'>
            {t('aiConfig.qualifiedHint')}
          </p>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='mcp-tool-desc'>{t('aiConfig.description')}</Label>
          <Input
            id='mcp-tool-desc'
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label>{t('aiConfig.riskLevel')}</Label>
            <Select
              value={riskLevel}
              onValueChange={(v) => setRiskLevel(v as 'read' | 'confirm')}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='read'>{t('aiConfig.riskRead')}</SelectItem>
                <SelectItem value='confirm'>
                  {t('aiConfig.riskConfirm')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className='flex items-end justify-between rounded-md border border-border px-3 py-2.5'>
            <Label htmlFor='mcp-tool-enabled'>{t('aiConfig.enabled')}</Label>
            <Switch
              id='mcp-tool-enabled'
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='mcp-tool-schema'>
            {t('aiConfig.inputSchemaOptional')}
          </Label>
          <Textarea
            id='mcp-tool-schema'
            rows={6}
            spellCheck={false}
            placeholder='{"type":"object","properties":{}}'
            className='font-mono text-xs'
            value={schemaText}
            onChange={(e) => setSchemaText(e.target.value)}
          />
        </div>
      </div>
    </DetailDrawer>
  )
}
