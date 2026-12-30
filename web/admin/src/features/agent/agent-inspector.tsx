import { useState } from 'react'
import { useI18n } from '@/i18n'
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  ListChecks,
  Loader2,
  Wrench,
  X,
  XCircle,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ToolArgsTable } from './tool-args-table'
import type {
  AgentToolCallTrace,
  AgentToolParamSpec,
  ChatTurn,
} from './agent-types'

function ToolTraceRow({
  tc,
  titleMap,
  paramSpecsMap,
}: {
  tc: AgentToolCallTrace
  titleMap: Map<string, string>
  paramSpecsMap?: Map<string, Record<string, AgentToolParamSpec>>
}) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const displayTitle =
    tc.tool_title || titleMap.get(tc.tool_name) || tc.tool_name

  const statusMeta: Record<
    AgentToolCallTrace['status'],
    { label: string; variant: 'info' | 'success' | 'warning' | 'destructive' }
  > = {
    running: { label: t('agent.toolStatusRunning'), variant: 'info' },
    ok: { label: t('agent.toolStatusOk'), variant: 'success' },
    pending_approval: {
      label: t('agent.toolStatusPendingApproval'),
      variant: 'warning',
    },
    error: { label: t('agent.toolStatusError'), variant: 'destructive' },
  }

  const meta = statusMeta[tc.status] ?? {
    label: tc.status,
    variant: 'info' as const,
  }

  const hasDetails =
    Boolean(tc.summary) ||
    (tc.arguments && Object.keys(tc.arguments).length > 0)

  return (
    <div className='relative overflow-hidden rounded-xl border border-border bg-card text-[13px] shadow-2xs'>
      {tc.status === 'running' ? (
        <div
          role='progressbar'
          aria-label={displayTitle}
          className='motion-indeterminate-track pointer-events-none absolute inset-x-0 top-0 z-10'
        >
          <div className='motion-indeterminate-bar' />
        </div>
      ) : null}
      <button
        type='button'
        onClick={() => hasDetails && setOpen((v) => !v)}
        className={cn(
          'flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
          hasDetails && 'cursor-pointer hover:bg-muted/40'
        )}
      >
        <span className='inline-flex min-w-0 items-center gap-2 text-foreground'>
          {tc.status === 'running' ? (
            <Loader2 className='size-3.5 shrink-0 animate-spin text-primary' />
          ) : (
            <Wrench className='size-3.5 shrink-0 text-primary' />
          )}
          <span className='truncate font-medium'>{displayTitle}</span>
        </span>
        <div className='flex shrink-0 items-center gap-1.5'>
          <Badge variant={meta.variant} className='text-[11px]'>
            {meta.label}
          </Badge>
          {hasDetails &&
            (open ? (
              <ChevronDown className='size-3.5 text-muted-foreground' />
            ) : (
              <ChevronRight className='size-3.5 text-muted-foreground' />
            ))}
        </div>
      </button>
      {open && hasDetails && (
        <div className='space-y-2 border-t border-border/70 bg-muted/25 px-3 py-2.5 text-[12px] leading-relaxed text-foreground/80'>
          <ToolArgsTable
            args={tc.arguments}
            paramSpecs={paramSpecsMap?.get(tc.tool_name)}
            compact
          />
          {tc.summary && (
            <div className='whitespace-pre-wrap'>{tc.summary}</div>
          )}
        </div>
      )}
    </div>
  )
}

interface AgentInspectorProps {
  turn: ChatTurn
  toolTitleMap: Map<string, string>
  toolParamSpecsMap?: Map<string, Record<string, AgentToolParamSpec>>
  onClose: () => void
}

export function AgentInspector({
  turn,
  toolTitleMap,
  toolParamSpecsMap,
  onClose,
}: AgentInspectorProps) {
  const { t } = useI18n()

  return (
    <aside className='flex h-full w-[310px] shrink-0 flex-col border-s border-border bg-muted/20'>
      <div className='flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-3.5'>
        <div className='flex items-center gap-2'>
          <ListChecks className='size-4 text-primary' />
          <span className='text-[13px] font-semibold text-foreground'>
            {t('agent.inspectorTitle')}
          </span>
        </div>
        <Button
          type='button'
          variant='ghost'
          size='icon'
          className='size-7 text-muted-foreground'
          aria-label={t('agent.collapseInspector')}
          onClick={onClose}
        >
          <X className='size-3.5' />
        </Button>
      </div>

      <div className='min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain p-3.5'>
        {turn.plan && turn.plan.length > 0 && (
          <section className='space-y-2.5'>
            <div className='flex items-center justify-between'>
              <span className='text-[12px] font-semibold tracking-wide text-foreground/80'>
                {t('agent.executionPlan')}
              </span>
              <span className='rounded-full bg-primary/10 px-2 py-0.5 font-mono text-[11px] font-medium text-primary tabular-nums'>
                {turn.plan.filter((s) => s.status === 'done').length}/
                {turn.plan.length}
              </span>
            </div>
            <ol className='max-h-[340px] space-y-2 overflow-y-auto overscroll-contain rounded-xl border border-border bg-card p-3 shadow-2xs'>
              {turn.plan.map((step, idx) => (
                <li
                  key={step.id || idx}
                  className='flex items-start gap-2.5 text-[13px] leading-snug'
                >
                  {step.status === 'done' ? (
                    <CheckCircle2 className='mt-0.5 size-4 shrink-0 text-success' />
                  ) : step.status === 'in_progress' ? (
                    <Loader2 className='mt-0.5 size-4 shrink-0 animate-spin text-primary' />
                  ) : step.status === 'failed' ? (
                    <XCircle className='mt-0.5 size-4 shrink-0 text-destructive' />
                  ) : (
                    <Circle className='mt-0.5 size-4 shrink-0 text-muted-foreground/50' />
                  )}
                  <span
                    className={cn(
                      step.status === 'in_progress'
                        ? 'font-medium text-foreground'
                        : 'text-foreground/85'
                    )}
                  >
                    {step.title}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}

        {turn.toolCalls && turn.toolCalls.length > 0 && (
          <section className='space-y-2.5'>
            <div className='flex items-center justify-between'>
              <span className='text-[12px] font-semibold tracking-wide text-foreground/80'>
                {t('agent.toolTrace')}
              </span>
              <span className='font-mono text-[11px] text-muted-foreground tabular-nums'>
                {t('agent.toolCallCount', { count: turn.toolCalls.length })}
              </span>
            </div>
            <div className='max-h-[168px] space-y-2 overflow-y-auto overscroll-contain pe-0.5'>
              {turn.toolCalls.map((tc, idx) => (
                <ToolTraceRow
                  key={`${tc.tool_name}-${idx}`}
                  tc={tc}
                  titleMap={toolTitleMap}
                  paramSpecsMap={toolParamSpecsMap}
                />
              ))}
            </div>
          </section>
        )}
      </div>
    </aside>
  )
}
