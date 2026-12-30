import { useI18n } from '@/i18n'
import { Loader2, MessageSquare, Pencil, Plus, Trash2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { QueryState } from '@/components/query-state'
import type { AgentSession } from './agent-types'

interface AgentSessionRailProps {
  sessions: AgentSession[]
  sessionId: string
  isLoading: boolean
  error: Error | null
  onRetry: () => void
  loadingSessionId: string | null
  renamingId: string | null
  renameDraft: string
  onRenameDraftChange: (val: string) => void
  onStartRename: (id: string, title: string) => void
  onCancelRename: () => void
  onSubmitRename: (id: string, title: string) => void
  onSelectSession: (id: string) => void
  onNewSession: () => void
  onRequestDelete: (target: { id: string; title: string }) => void
}

function formatRelativeTime(
  iso: string,
  t: (key: string, params?: Record<string, string | number>) => string,
  locale: string
): string {
  if (!iso) return ''
  const diff = Date.now() - new Date(iso).getTime()
  const mins = Math.floor(diff / 60_000)
  if (mins < 1) return t('agent.relJustNow')
  if (mins < 60) return t('agent.relMinutesAgo', { count: mins })
  const hours = Math.floor(mins / 60)
  if (hours < 24) return t('agent.relHoursAgo', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return t('agent.relDaysAgo', { count: days })
  return new Date(iso).toLocaleDateString(locale)
}

export function AgentSessionRail({
  sessions,
  sessionId,
  isLoading,
  error,
  onRetry,
  loadingSessionId,
  renamingId,
  renameDraft,
  onRenameDraftChange,
  onStartRename,
  onCancelRename,
  onSubmitRename,
  onSelectSession,
  onNewSession,
  onRequestDelete,
}: AgentSessionRailProps) {
  const { t, locale } = useI18n()

  return (
    <div className='flex h-full min-h-0 flex-col bg-muted/25'>
      <div className='flex shrink-0 items-center justify-between gap-2 border-b border-border px-3 py-2.5'>
        <span className='text-xs font-semibold text-foreground'>
          {t('agent.historySessions')}
        </span>
        <Button
          type='button'
          size='sm'
          variant='outline'
          className='h-7 gap-1 px-2 text-xs'
          onClick={onNewSession}
        >
          <Plus className='size-3.5' />
          {t('agent.newSession')}
        </Button>
      </div>
      <div className='min-h-0 flex-1 overflow-y-auto overscroll-contain p-2'>
        <QueryState
          isLoading={isLoading}
          error={error}
          isEmpty={sessions.length === 0}
          emptyText={t('agent.emptySessions')}
          onRetry={onRetry}
          skeleton={
            <div className='space-y-1.5 py-1'>
              <Skeleton className='h-11 w-full rounded-lg' />
              <Skeleton className='h-11 w-full rounded-lg' />
              <Skeleton className='h-11 w-full rounded-lg' />
            </div>
          }
        >
          <div className='space-y-1'>
            {sessions.map((s) => {
              const active = s.id === sessionId
              const isRenaming = renamingId === s.id
              const isLoadingItem = loadingSessionId === s.id
              return (
                <div
                  key={s.id}
                  aria-busy={isLoadingItem || undefined}
                  className={cn(
                    'group flex items-center gap-1.5 rounded-lg px-2.5 py-2 text-xs transition-colors',
                    active
                      ? 'bg-sidebar-active text-sidebar-active-foreground'
                      : 'text-foreground hover:bg-muted/70'
                  )}
                >
                  {isRenaming ? (
                    <form
                      className='flex flex-1 items-center gap-1'
                      onSubmit={(e) => {
                        e.preventDefault()
                        if (renameDraft.trim()) {
                          onSubmitRename(s.id, renameDraft.trim())
                        }
                      }}
                    >
                      <Input
                        autoFocus
                        value={renameDraft}
                        onChange={(e) => onRenameDraftChange(e.target.value)}
                        onBlur={onCancelRename}
                        className='h-6 bg-background px-1.5 text-xs'
                      />
                    </form>
                  ) : (
                    <>
                      <button
                        type='button'
                        onClick={() => onSelectSession(s.id)}
                        className='flex min-w-0 flex-1 items-start gap-2 rounded-md text-left focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                      >
                        {isLoadingItem ? (
                          <Loader2
                            className='mt-0.5 size-3.5 shrink-0 animate-spin text-primary'
                            aria-hidden='true'
                          />
                        ) : (
                          <MessageSquare
                            className='mt-0.5 size-3.5 shrink-0 opacity-60'
                            aria-hidden='true'
                          />
                        )}
                        <div className='min-w-0 flex-1'>
                          <div className='flex items-center gap-1.5'>
                            <span className='truncate font-medium'>
                              {s.title}
                            </span>
                            {s.status === 'running' && (
                              <span
                                title={t('agent.runningInBg')}
                                className='size-1.5 shrink-0 animate-pulse rounded-full bg-primary'
                              />
                            )}
                            {s.status === 'awaiting_approval' && (
                              <span
                                title={t('agent.toolStatusPendingApproval')}
                                className='size-1.5 shrink-0 rounded-full bg-warning'
                              />
                            )}
                          </div>
                          <div className='mt-0.5 flex items-center gap-2 text-[10px] text-muted-foreground'>
                            <span>
                              {formatRelativeTime(s.updated_at, t, locale)}
                            </span>
                            {s.status === 'running' && (
                              <span className='text-primary'>
                                {t('agent.runningInBg')}
                              </span>
                            )}
                            {s.status === 'awaiting_approval' && (
                              <span className='text-warning'>
                                {t('agent.pendingConfirmShort')}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                      <div className='flex shrink-0 items-center gap-0.5 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100'>
                        <button
                          type='button'
                          title={t('agent.rename')}
                          aria-label={t('agent.rename')}
                          onClick={() => onStartRename(s.id, s.title)}
                          className='rounded p-1 text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                        >
                          <Pencil className='size-3' aria-hidden='true' />
                        </button>
                        <button
                          type='button'
                          title={t('agent.deleteSession')}
                          aria-label={t('agent.deleteSession')}
                          onClick={() =>
                            onRequestDelete({ id: s.id, title: s.title })
                          }
                          className='rounded p-1 text-muted-foreground hover:bg-background hover:text-destructive focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                        >
                          <Trash2 className='size-3' aria-hidden='true' />
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}
          </div>
        </QueryState>
      </div>
    </div>
  )
}
