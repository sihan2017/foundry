import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  FileText,
  GitBranch,
  Loader2,
  Settings2,
  ShieldAlert,
  XCircle,
} from 'lucide-react'
import { AssistantAvatar } from '@/assets/logo'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  formatFileSize,
  type AgentStatusResp,
  type AgentToolParamSpec,
  type ChatTurn,
} from './agent-types'
import { MarkdownMessage } from './markdown-message'
import { ToolArgsTable } from './tool-args-table'

function ReasoningBlock({
  reasoning,
  streaming,
  hasContent,
}: {
  reasoning: string
  streaming?: boolean
  hasContent?: boolean
}) {
  const { t } = useI18n()
  const isThinking = Boolean(streaming && !hasContent)
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null)
  const expanded = manualExpanded !== null ? manualExpanded : isThinking

  return (
    <div className='w-full rounded-xl border border-border bg-muted/30 text-[13px]'>
      <button
        type='button'
        onClick={() => setManualExpanded(!expanded)}
        className='flex w-full items-center gap-2 rounded-xl px-3.5 py-2 text-left font-medium text-foreground/80 transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
      >
        <Brain className='size-4 shrink-0 text-primary' />
        <span>{t('agent.reasoningTitle')}</span>
        {isThinking && (
          <span className='inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-normal text-primary'>
            <Loader2 className='size-3 animate-spin' />
            {t('agent.reasoningStreaming')}
          </span>
        )}
        {expanded ? (
          <ChevronDown className='ms-auto size-4 shrink-0 text-muted-foreground' />
        ) : (
          <ChevronRight className='ms-auto size-4 shrink-0 text-muted-foreground' />
        )}
      </button>
      {expanded && (
        <div className='max-h-56 overflow-y-auto overscroll-contain border-t border-border/70 px-3.5 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap text-foreground/75'>
          {reasoning}
        </div>
      )}
    </div>
  )
}

function CopyReplyButton({ text }: { text: string }) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  return (
    <button
      type='button'
      onClick={() => {
        void navigator.clipboard?.writeText(text)
        setCopied(true)
        setTimeout(() => setCopied(false), 1500)
      }}
      title={t('agent.copyReply')}
      aria-label={copied ? t('common.copied') : t('agent.copyReply')}
      className='inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
    >
      {copied ? (
        <>
          <Check className='size-3 text-success' />
          <span>{t('common.copied')}</span>
        </>
      ) : (
        <>
          <Copy className='size-3' />
          <span>{t('common.copy')}</span>
        </>
      )}
    </button>
  )
}

interface AgentMessageListProps {
  turns: ChatTurn[]
  status?: AgentStatusResp
  canConfigureModels: boolean
  userDisplayName: string
  userAvatarSrc: string
  userInitials: string
  quickPrompts: string[]
  onSelectQuickPrompt: (prompt: string) => void
  resolvingActionId?: string
  resolvingDecision?: 'confirm' | 'reject'
  toolParamSpecsMap?: Map<string, Record<string, AgentToolParamSpec>>
  onResolveAction: (actionId: string, decision: 'confirm' | 'reject') => void
}

export function AgentMessageList({
  turns,
  status,
  canConfigureModels,
  userDisplayName,
  userAvatarSrc,
  userInitials,
  quickPrompts,
  onSelectQuickPrompt,
  resolvingActionId,
  resolvingDecision,
  toolParamSpecsMap,
  onResolveAction,
}: AgentMessageListProps) {
  const { t } = useI18n()

  if (turns.length === 0) {
    return (
      <div className='space-y-5 py-8'>
        <div className='flex flex-col items-center space-y-2.5 text-center'>
          <AssistantAvatar className='size-12 shadow-sm' />
          <h3 className='text-lg font-semibold text-foreground'>
            {t('agent.welcomeGreeting', { title: t('agent.title') })}
          </h3>
          <p className='max-w-lg text-[13px] leading-relaxed text-muted-foreground'>
            {t('agent.welcomeSubtitle')}
          </p>
        </div>

        <div className='grid gap-2.5 sm:grid-cols-2'>
          {quickPrompts.map((q) => (
            <button
              key={q}
              type='button'
              onClick={() => onSelectQuickPrompt(q)}
              className='rounded-xl border border-border bg-background/80 px-4 py-3 text-left text-[13px] leading-relaxed text-foreground transition-[border-color,background-color] duration-150 ease-[var(--ease-out)] hover:border-primary/40 hover:bg-primary/[0.04] focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
            >
              {q}
            </button>
          ))}
        </div>

        {status && !status.llm_configured && (
          <div className='space-y-2 rounded-xl border border-dashed border-border bg-muted/35 p-3.5 text-[11px] leading-relaxed text-muted-foreground'>
            <p>{t('agent.statusHint')}</p>
            {canConfigureModels && (
              <Button size='sm' variant='outline' className='h-7 text-xs' asChild>
                <Link to='/ai-models'>
                  <Settings2 className='size-3.5' />
                  {t('agent.configureModels')}
                </Link>
              </Button>
            )}
          </div>
        )}
      </div>
    )
  }

  return (
    <>
      {turns.map((turn) =>
        turn.role === 'user' ? (
          <div key={turn.id} className='flex items-start justify-end gap-3'>
            <div className='max-w-[82%] space-y-2 rounded-2xl rounded-tr-sm bg-primary px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap text-primary-foreground shadow-2xs'>
              {turn.images && turn.images.length > 0 && (
                <div className='flex flex-wrap gap-1.5'>
                  {turn.images.map((img, i) => (
                    <img
                      key={`${img.name ?? 'img'}-${i}`}
                      src={img.data_url || img.url}
                      alt={img.name || 'attachment'}
                      className='h-20 max-w-[140px] rounded-md border border-white/20 object-cover'
                    />
                  ))}
                </div>
              )}
              {turn.files && turn.files.length > 0 && (
                <div className='flex flex-wrap gap-1.5'>
                  {turn.files.map((f, i) => (
                    <span
                      key={`${f.name}-${i}`}
                      className='inline-flex items-center gap-1.5 rounded-md bg-white/15 px-2 py-1 text-[11px]'
                    >
                      <FileText className='size-3 shrink-0' />
                      <span className='max-w-[160px] truncate'>{f.name}</span>
                      <span className='opacity-75'>
                        {formatFileSize(f.size)}
                      </span>
                    </span>
                  ))}
                </div>
              )}
              <div>{turn.content}</div>
            </div>
            <Avatar className='mt-0.5 size-8 shrink-0 border border-border shadow-2xs'>
              <AvatarImage src={userAvatarSrc} alt={userDisplayName} />
              <AvatarFallback className='bg-primary/10 text-xs font-semibold text-primary'>
                {userInitials}
              </AvatarFallback>
            </Avatar>
          </div>
        ) : (
          <div key={turn.id} className='flex items-start gap-3'>
            <AssistantAvatar className='mt-0.5 size-8' />
            <div className='min-w-0 flex-1 space-y-3'>
              {turn.reasoning && (
                <ReasoningBlock
                  reasoning={turn.reasoning}
                  streaming={turn.streaming}
                  hasContent={Boolean(turn.content)}
                />
              )}

              {turn.pendingActions && turn.pendingActions.length > 0 && (
                <div className='space-y-2.5'>
                  {turn.pendingActions.map((act) => {
                    const isThisAct = resolvingActionId === act.id
                    const isApproving =
                      isThisAct && resolvingDecision === 'confirm'
                    const isRejecting =
                      isThisAct && resolvingDecision === 'reject'
                    return (
                      <div
                        key={act.id}
                        className='space-y-2 rounded-xl border border-warning/40 bg-warning/5 p-4 text-[13px]'
                      >
                        <div className='flex items-center justify-between gap-2'>
                          <span className='inline-flex items-center gap-1.5 font-semibold text-foreground'>
                            <ShieldAlert className='size-4 text-warning' />
                            {act.title || t('agent.approvalTitle')}
                          </span>
                          {act.status === 'pending' && (
                            <Badge variant='warning' className='gap-1'>
                              {t('agent.pendingConfirmShort')}
                            </Badge>
                          )}
                          {act.status === 'approved' && (
                            <Badge variant='success' className='gap-1'>
                              <CheckCircle2 className='size-3' />
                              {t('agent.approvedTag')}
                            </Badge>
                          )}
                          {act.status === 'rejected' && (
                            <Badge variant='secondary' className='gap-1'>
                              <XCircle className='size-3' />
                              {t('agent.rejectedTag')}
                            </Badge>
                          )}
                        </div>
                        <p className='text-[12.5px] text-muted-foreground'>
                          {act.description || t('agent.approvalHint')}
                        </p>
                        <ToolArgsTable
                          args={act.arguments}
                          paramSpecs={toolParamSpecsMap?.get(act.tool_name)}
                        />
                        {act.result && (
                          <div className='rounded-lg border border-border/70 bg-card p-3'>
                            <MarkdownMessage content={act.result} />
                          </div>
                        )}
                        {act.status === 'pending' && (
                          <div className='flex items-center justify-end gap-2 pt-1'>
                            <Button
                              type='button'
                              size='sm'
                              variant='outline'
                              className='h-8 text-xs'
                              loading={isRejecting}
                              disabled={isThisAct}
                              onClick={() => onResolveAction(act.id, 'reject')}
                            >
                              {t('agent.rejectBtn')}
                            </Button>
                            <Button
                              type='button'
                              size='sm'
                              className='h-8 text-xs'
                              loading={isApproving}
                              disabled={isThisAct}
                              onClick={() => onResolveAction(act.id, 'confirm')}
                            >
                              {t('agent.approveBtn')}
                            </Button>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              )}

              {turn.content ? (
                <div className='min-w-0'>
                  <MarkdownMessage
                    content={turn.content}
                    streaming={turn.streaming}
                  />
                </div>
              ) : turn.streaming && !turn.reasoning ? (
                <div className='inline-flex items-center gap-2 text-[13px] text-muted-foreground'>
                  <Loader2 className='size-4 animate-spin text-primary' />
                  <span>{t('agent.sending')}</span>
                </div>
              ) : null}

              {!turn.streaming && (turn.activeModel || turn.content) && (
                <div className='flex flex-wrap items-center gap-2.5 pt-1 text-[11px] text-muted-foreground'>
                  {turn.activeModel && (
                    <span className='font-mono'>{turn.activeModel}</span>
                  )}
                  {turn.fallbackUsed && (
                    <Badge variant='warning' className='gap-1 text-[10px]'>
                      <GitBranch className='size-2.5' />
                      {t('agent.fallbackTag')}
                    </Badge>
                  )}
                  {turn.content && <CopyReplyButton text={turn.content} />}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </>
  )
}
