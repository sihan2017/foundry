import { useState } from 'react'
import { useI18n } from '@/i18n'
import { toast } from 'sonner'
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
import { Textarea } from '@/components/ui/textarea'
import { DetailDrawer } from '@/components/workspace'
import type {
  AIMCPTool,
  AISkill,
  BuiltinToolItem,
  AIAgent,
} from './ai-config-types'
import type { AgentModelProfile } from './model-settings-types'

export interface AIAgentFormPayload {
  code: string
  name: string
  description: string
  system_prompt: string
  default_model_id: string | null
  skill_codes: string[]
  tool_names: string[]
  enabled: boolean
}

interface AIAgentDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  agent: AIAgent | null
  models: AgentModelProfile[]
  skills: AISkill[]
  mcpTools: AIMCPTool[]
  builtinTools: BuiltinToolItem[]
  saving: boolean
  onSubmit: (payload: AIAgentFormPayload) => void
}

function toggleValue(
  list: string[],
  value: string,
  checked: boolean
): string[] {
  return checked
    ? [...new Set([...list, value])]
    : list.filter((v) => v !== value)
}

export function AIAgentDrawer({
  open,
  onOpenChange,
  agent,
  models,
  skills,
  mcpTools,
  builtinTools,
  saving,
  onSubmit,
}: AIAgentDrawerProps) {
  const { t } = useI18n()
  const [code, setCode] = useState(() => agent?.code ?? '')
  const [name, setName] = useState(() => agent?.name ?? '')
  const [description, setDescription] = useState(() => agent?.description ?? '')
  const [systemPrompt, setSystemPrompt] = useState(
    () => agent?.system_prompt ?? ''
  )
  const [defaultModelId, setDefaultModelId] = useState(
    () => agent?.default_model_id ?? ''
  )
  const [skillCodes, setSkillCodes] = useState<string[]>(
    () => agent?.skill_codes ?? []
  )
  const [toolNames, setToolNames] = useState<string[]>(
    () => agent?.tool_names ?? []
  )
  const [enabled, setEnabled] = useState(() => agent?.enabled ?? true)

  // Group MCP tools by server code for a compact grouped checklist.
  const mcpGroups = new Map<string, AIMCPTool[]>()
  for (const tool of mcpTools) {
    const key = tool.server_code || tool.server_id
    const arr = mcpGroups.get(key) ?? []
    arr.push(tool)
    mcpGroups.set(key, arr)
  }

  const handleSubmit = () => {
    if (!name.trim()) {
      toast.error(t('aiConfig.nameRequired'))
      return
    }
    if (!agent && !/^[a-z][a-z0-9_-]{1,63}$/.test(code.trim())) {
      toast.error(t('aiConfig.codeInvalid'))
      return
    }
    onSubmit({
      code: code.trim(),
      name: name.trim(),
      description: description.trim(),
      system_prompt: systemPrompt,
      default_model_id: defaultModelId || null,
      skill_codes: skillCodes,
      tool_names: toolNames,
      enabled,
    })
  }

  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      className='sm:max-w-xl'
      title={agent ? t('aiConfig.editAgent') : t('aiConfig.createAgent')}
      description={t('aiConfig.agentDrawerDesc')}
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
            <Label htmlFor='ai-agent-code'>{t('aiConfig.code')}</Label>
            <Input
              id='ai-agent-code'
              value={code}
              disabled={!!agent}
              placeholder='foundry-assistant'
              onChange={(e) => setCode(e.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='ai-agent-name'>{t('aiConfig.name')}</Label>
            <Input
              id='ai-agent-name'
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='ai-agent-desc'>{t('aiConfig.description')}</Label>
          <Input
            id='ai-agent-desc'
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor='ai-agent-prompt'>{t('aiConfig.systemPrompt')}</Label>
          <Textarea
            id='ai-agent-prompt'
            rows={6}
            className='font-mono text-xs'
            value={systemPrompt}
            onChange={(e) => setSystemPrompt(e.target.value)}
          />
        </div>

        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label>{t('aiConfig.defaultModel')}</Label>
            <Select
              value={defaultModelId || '__none__'}
              onValueChange={(v) =>
                setDefaultModelId(v === '__none__' ? '' : v)
              }
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='__none__'>
                  {t('aiConfig.noDefaultModel')}
                </SelectItem>
                {models.map((m) => (
                  <SelectItem key={m.id} value={m.id}>
                    {m.name} ({m.model})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className='flex items-end justify-between rounded-md border border-border px-3 py-2.5'>
            <Label htmlFor='ai-agent-enabled'>{t('aiConfig.enabled')}</Label>
            <Switch
              id='ai-agent-enabled'
              checked={enabled}
              onCheckedChange={setEnabled}
            />
          </div>
        </div>

        <div className='space-y-2'>
          <Label>{t('aiConfig.skillsBind')}</Label>
          {skills.length === 0 ? (
            <p className='text-xs text-muted-foreground'>
              {t('aiConfig.noSkillsAvailable')}
            </p>
          ) : (
            <div className='grid max-h-36 gap-2 overflow-y-auto rounded-md border border-border p-3 sm:grid-cols-2'>
              {skills.map((s) => (
                <label key={s.id} className='flex items-center gap-2 text-sm'>
                  <Checkbox
                    checked={skillCodes.includes(s.code)}
                    onCheckedChange={(c) =>
                      setSkillCodes(toggleValue(skillCodes, s.code, c === true))
                    }
                  />
                  <span className='truncate'>{s.name}</span>
                  <span className='font-mono text-xs text-muted-foreground'>
                    {s.code}
                  </span>
                </label>
              ))}
            </div>
          )}
        </div>

        <div className='space-y-2'>
          <Label>{t('aiConfig.toolsBind')}</Label>
          {builtinTools.length === 0 && mcpGroups.size === 0 ? (
            <p className='text-xs text-muted-foreground'>
              {t('aiConfig.noToolsAvailable')}
            </p>
          ) : (
            <div className='max-h-64 space-y-3 overflow-y-auto rounded-md border border-border p-3'>
              {builtinTools.length > 0 ? (
                <div className='space-y-2'>
                  <p className='text-xs font-medium text-muted-foreground'>
                    {t('aiConfig.builtinToolsGroup')}
                  </p>
                  <div className='grid gap-1.5 sm:grid-cols-2'>
                    {builtinTools.map((b) => (
                      <label
                        key={b.name}
                        className='flex items-center gap-2 text-xs'
                        title={b.description}
                      >
                        <Checkbox
                          checked={toolNames.includes(b.name)}
                          onCheckedChange={(c) =>
                            setToolNames(
                              toggleValue(toolNames, b.name, c === true)
                            )
                          }
                        />
                        <span className='truncate'>{b.title || b.name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ) : null}
              {Array.from(mcpGroups.entries()).map(([groupKey, items]) => (
                <div key={groupKey} className='space-y-2'>
                  <p className='font-mono text-xs font-medium text-muted-foreground'>
                    MCP · {groupKey}
                  </p>
                  <div className='grid gap-1.5 sm:grid-cols-2'>
                    {items.map((tool) => (
                      <label
                        key={tool.id}
                        className='flex items-center gap-2 text-xs'
                        title={tool.description}
                      >
                        <Checkbox
                          checked={toolNames.includes(tool.qualified_name)}
                          onCheckedChange={(c) =>
                            setToolNames(
                              toggleValue(
                                toolNames,
                                tool.qualified_name,
                                c === true
                              )
                            )
                          }
                        />
                        <span className='truncate'>{tool.tool_name}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </DetailDrawer>
  )
}
