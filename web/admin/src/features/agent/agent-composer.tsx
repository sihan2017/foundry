import { useRef } from 'react'
import { useI18n } from '@/i18n'
import {
  ArrowUp,
  Eye,
  FileText,
  ListChecks,
  Paperclip,
  Square,
  X,
  Zap,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import {
  AUTO_MODEL_VALUE,
  formatFileSize,
  type AgentPublicModel,
  type PendingAttachment,
} from './agent-types'

interface AgentComposerProps {
  input: string
  onInputChange: (val: string) => void
  attachments: PendingAttachment[]
  onRemoveAttachment: (index: number) => void
  onFilesSelected: (files: FileList) => void
  executionMode: 'plan' | 'direct'
  onExecutionModeChange: (mode: 'plan' | 'direct') => void
  enabledModels: AgentPublicModel[]
  selectedModelId: string
  onSelectModel: (id: string) => void
  isStreaming: boolean
  onSend: () => void
  onStop: () => void
}

export function AgentComposer({
  input,
  onInputChange,
  attachments,
  onRemoveAttachment,
  onFilesSelected,
  executionMode,
  onExecutionModeChange,
  enabledModels,
  selectedModelId,
  onSelectModel,
  isStreaming,
  onSend,
  onStop,
}: AgentComposerProps) {
  const { t } = useI18n()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const selectedModel = enabledModels.find((m) => m.id === selectedModelId)
  const hasImageAttachment = attachments.some((a) => a.kind === 'image')

  return (
    <div className='shrink-0 px-5 pt-2 pb-3'>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          onSend()
        }}
        className='w-full rounded-2xl border border-border bg-background shadow-xs transition-shadow focus-within:border-primary/45 focus-within:ring-2 focus-within:ring-primary/15'
      >
        {attachments.length > 0 && (
          <div className='space-y-1.5 border-b border-border/60 px-3 pt-2.5 pb-2'>
            <div className='flex flex-wrap gap-2'>
              {attachments.map((att, idx) =>
                att.kind === 'image' ? (
                  <div
                    key={`${att.image.name ?? 'img'}-${idx}`}
                    className='group relative size-14 overflow-hidden rounded-lg border border-border bg-muted'
                  >
                    <img
                      src={att.image.data_url || att.image.url}
                      alt={att.image.name || 'upload'}
                      className='size-full object-cover'
                    />
                    <button
                      type='button'
                      aria-label={t('agent.removeImage')}
                      onClick={() => onRemoveAttachment(idx)}
                      className='absolute top-0.5 right-0.5 flex size-4 items-center justify-center rounded-full bg-foreground/80 text-background'
                    >
                      <X className='size-2.5' />
                    </button>
                  </div>
                ) : (
                  <div
                    key={`${att.file.name}-${idx}`}
                    className='inline-flex max-w-[220px] items-center gap-1.5 rounded-lg border border-border bg-muted/60 px-2.5 py-1.5 text-[11px]'
                  >
                    <FileText className='size-3.5 shrink-0 text-primary' />
                    <div className='min-w-0 flex-1 leading-tight'>
                      <p className='truncate font-medium text-foreground'>
                        {att.file.name}
                      </p>
                      <p className='text-[10px] text-muted-foreground'>
                        {formatFileSize(att.file.size)}
                      </p>
                    </div>
                    <button
                      type='button'
                      aria-label={t('agent.removeImage')}
                      onClick={() => onRemoveAttachment(idx)}
                      className='flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground'
                    >
                      <X className='size-3' />
                    </button>
                  </div>
                )
              )}
            </div>
            {hasImageAttachment &&
              selectedModel &&
              !selectedModel.supports_vision && (
                <p className='text-[11px] text-warning'>
                  {t('agent.visionUnsupportedHint')}
                </p>
              )}
          </div>
        )}

        <input
          ref={fileInputRef}
          type='file'
          multiple
          className='hidden'
          onChange={(e) => {
            if (e.target.files) onFilesSelected(e.target.files)
            e.target.value = ''
          }}
        />

        <Textarea
          rows={2}
          value={input}
          onChange={(e) => onInputChange(e.target.value)}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return
            if (
              (e.key === 'Enter' && !e.shiftKey) ||
              ((e.metaKey || e.ctrlKey) && e.key === 'Enter')
            ) {
              e.preventDefault()
              onSend()
            }
          }}
          placeholder={t('agent.intentPlaceholder')}
          className='max-h-40 min-h-[56px] resize-none border-0 bg-transparent px-4 pt-3 pb-1 text-[14px] leading-relaxed shadow-none placeholder:text-muted-foreground/75 focus-visible:ring-0'
        />

        {/* Inline Composer Toolbar */}
        <div className='flex flex-wrap items-center justify-between gap-2 px-2.5 pt-1 pb-2'>
          <div className='flex flex-wrap items-center gap-1.5'>
            <Button
              type='button'
              size='icon'
              variant='ghost'
              className='size-7 rounded-lg text-muted-foreground hover:text-foreground'
              title={t('agent.attachImage')}
              aria-label={t('agent.attachImage')}
              onClick={() => fileInputRef.current?.click()}
            >
              <Paperclip className='size-4' />
            </Button>

            {/* Plan vs Direct Execution Mode Toggle */}
            <div className='inline-flex items-center rounded-lg border border-border/80 bg-muted/40 p-0.5 text-[11px]'>
              <button
                type='button'
                aria-pressed={executionMode === 'plan'}
                onClick={() => onExecutionModeChange('plan')}
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-md px-2 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                  executionMode === 'plan'
                    ? 'bg-card text-primary shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <ListChecks className='size-3' />
                {t('agent.modePlan')}
              </button>
              <button
                type='button'
                aria-pressed={executionMode === 'direct'}
                onClick={() => onExecutionModeChange('direct')}
                className={cn(
                  'inline-flex h-6 items-center gap-1 rounded-md px-2 font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                  executionMode === 'direct'
                    ? 'bg-card text-foreground shadow-2xs'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Zap className='size-3' />
                {t('agent.modeDirectAnswer')}
              </button>
            </div>

            {/* Compact Model Picker */}
            {enabledModels.length > 0 && (
              <Select value={selectedModelId} onValueChange={onSelectModel}>
                <SelectTrigger className='h-7 w-auto max-w-[200px] gap-1 border-border/80 bg-muted/30 px-2 text-[11px] text-foreground'>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={AUTO_MODEL_VALUE}>
                    {t('agent.autoRoute')}
                  </SelectItem>
                  {enabledModels.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      <span className='inline-flex items-center gap-1.5'>
                        <span>{m.name}</span>
                        {m.supports_vision && (
                          <Eye className='size-3 text-primary' />
                        )}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>

          {isStreaming ? (
            <Button
              type='button'
              size='icon'
              variant='destructive'
              className='size-8 shrink-0 rounded-full'
              onClick={onStop}
              title={t('agent.stopGenerating')}
              aria-label={t('agent.stopGenerating')}
            >
              <Square className='size-3 fill-current' />
            </Button>
          ) : (
            <Button
              type='submit'
              size='icon'
              className='size-8 shrink-0 rounded-full'
              disabled={!input.trim() && attachments.length === 0}
              aria-label={t('agent.send')}
            >
              <ArrowUp className='size-4' />
            </Button>
          )}
        </div>
      </form>
    </div>
  )
}
