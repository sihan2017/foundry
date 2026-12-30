import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useLocation } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  ArrowDown,
  History,
  Maximize2,
  Minimize2,
  PanelRight,
  X,
} from 'lucide-react'
import { toast } from 'sonner'
import { AssistantAvatar } from '@/assets/logo'
import { useAuthStore } from '@/stores/auth-store'
import {
  apiDelete,
  apiGet,
  apiGetStream,
  apiPatch,
  apiPost,
  apiPostStream,
} from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { useAgentCopilot } from '@/context/agent-provider'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { useSidebar } from '@/components/ui/sidebar'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { AgentComposer } from './agent-composer'
import { AgentInspector } from './agent-inspector'
import { AgentMessageList } from './agent-message-list'
import { AgentSessionRail } from './agent-session-rail'
import {
  AUTO_MODEL_VALUE,
  extractClipboardFiles,
  isTextLikeFile,
  MAX_ATTACHMENTS,
  MAX_FILE_SIZE_BYTES,
  MAX_IMAGE_SIZE_BYTES,
  MAX_TEXT_READ_BYTES,
  messageToTurn,
  readFileAsDataURL,
  readStoredSessionId,
  writeStoredSessionId,
  type AgentFileAttachment,
  type AgentImageAttachment,
  type AgentModelAttempt,
  type AgentPendingAction,
  type AgentPlanStep,
  type AgentPublicModel,
  type AgentSession,
  type AgentSessionDetail,
  type AgentSessionMessage,
  type AgentStatusResp,
  type AgentStreamEvent,
  type AgentToolCallTrace,
  type ChatTurn,
  type PendingAttachment,
} from './agent-types'

export type {
  AgentFileAttachment,
  AgentImageAttachment,
  AgentModelAttempt,
  AgentPendingAction,
  AgentPlanStep,
  AgentPublicModel,
  AgentSession,
  AgentSessionMessage,
  AgentStatusResp,
  AgentStreamEvent,
  AgentToolCallTrace,
}

export function AgentCopilotPanel({
  embedded = false,
  onClose,
}: {
  embedded?: boolean
  onClose?: () => void
}) {
  const { t } = useI18n()
  const qc = useQueryClient()
  const pathname = useLocation({ select: (l) => l.pathname })
  const canConfigureModels = useAuthStore((s) =>
    s.auth.hasPermission('agent:model:read')
  )
  const currentUser = useAuthStore((s) => s.auth.user)
  const userDisplayName =
    currentUser?.display_name ||
    currentUser?.username ||
    t('agent.meFallback')
  const userAvatarSrc =
    currentUser?.avatar_url ||
    `/api/v1/avatar/${currentUser?.code || currentUser?.username || 'ADMIN'}`
  const userInitials = userDisplayName.slice(0, 1).toUpperCase()
  const { pendingRequest, consumePendingRequest } = useAgentCopilot()

  const [sessionId, setSessionId] = useState<string>(() =>
    pendingRequest?.newSession ? '' : readStoredSessionId()
  )
  const [executionMode, setExecutionMode] = useState<'plan' | 'direct'>('plan')
  const [selectedModelId, setSelectedModelId] = useState(AUTO_MODEL_VALUE)
  const [input, setInput] = useState('')
  const [attachments, setAttachments] = useState<PendingAttachment[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [isStreaming, setIsStreaming] = useState(false)
  const [fullscreen, setFullscreen] = useState(false)
  const [sessionsDrawerOpen, setSessionsDrawerOpen] = useState(false)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [selectedTurnId, setSelectedTurnId] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameDraft, setRenameDraft] = useState('')
  const [showScrollBottom, setShowScrollBottom] = useState(false)
  const [loadingSessionId, setLoadingSessionId] = useState<string | null>(null)
  const [deleteSessionTarget, setDeleteSessionTarget] = useState<{
    id: string
    title: string
  } | null>(null)

  const listRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)
  const stickToBottomRef = useRef(true)
  const attachedSessionRef = useRef<string>('')

  useEffect(() => {
    writeStoredSessionId(sessionId)
  }, [sessionId])

  useEffect(() => {
    if (!fullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setFullscreen(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen])

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  const statusQuery = useQuery({
    queryKey: ['agent-status'],
    queryFn: () => apiGet<AgentStatusResp>('/api/v1/agent/status'),
    staleTime: 30_000,
    retry: false,
  })

  const sessionsQuery = useQuery({
    queryKey: ['agent-sessions'],
    queryFn: () => apiGet<AgentSession[]>('/api/v1/agent/sessions'),
    staleTime: 10_000,
    refetchInterval: isStreaming ? 5_000 : 15_000,
    retry: false,
  })

  const toolTitleMap = useMemo(() => {
    const map = new Map<string, string>()
    for (const tool of statusQuery.data?.tools ?? []) {
      if (tool.title) map.set(tool.name, tool.title)
    }
    return map
  }, [statusQuery.data?.tools])

  const toolParamSpecsMap = useMemo(() => {
    const map = new Map<
      string,
      NonNullable<AgentStatusResp['tools'][number]['parameters']>
    >()
    for (const tool of statusQuery.data?.tools ?? []) {
      if (tool.parameters) map.set(tool.name, tool.parameters)
    }
    return map
  }, [statusQuery.data?.tools])

  const scrollToBottom = useCallback((smooth = false) => {
    const el = listRef.current
    if (!el) return
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    })
    stickToBottomRef.current = true
    setShowScrollBottom(false)
  }, [])

  const applyStreamEvent = useCallback(
    (
      ev: AgentStreamEvent,
      targetAssistantId: string,
      onResolvedSession?: (sid: string) => void
    ) => {
      const patchAssistant = (updater: (cur: ChatTurn) => ChatTurn) => {
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === targetAssistantId ||
            (ev.message_id && turn.id === ev.message_id)
              ? updater(turn)
              : turn
          )
        )
      }

      switch (ev.type) {
        case 'session':
          if (ev.session_id) {
            setSessionId(ev.session_id)
            onResolvedSession?.(ev.session_id)
          }
          if (ev.message_id && ev.message_id !== targetAssistantId) {
            setTurns((prev) =>
              prev.map((turn) =>
                turn.id === targetAssistantId
                  ? { ...turn, id: ev.message_id! }
                  : turn
              )
            )
          }
          void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
          break
        case 'meta':
          if (ev.session_id) setSessionId(ev.session_id)
          patchAssistant((cur) => ({
            ...cur,
            activeModel: ev.model || cur.activeModel,
            fallbackUsed: ev.fallback_used ?? cur.fallbackUsed,
          }))
          break
        case 'reasoning':
          if (ev.delta) {
            patchAssistant((cur) => ({
              ...cur,
              reasoning: (cur.reasoning ?? '') + ev.delta,
            }))
          }
          break
        case 'content':
          if (ev.delta) {
            patchAssistant((cur) => ({
              ...cur,
              content: cur.content + ev.delta,
            }))
          }
          break
        case 'plan_update':
          if (ev.plan) {
            patchAssistant((cur) => ({ ...cur, plan: ev.plan }))
          }
          break
        case 'tool_start':
          if (ev.tool_name) {
            patchAssistant((cur) => ({
              ...cur,
              toolCalls: [
                ...(cur.toolCalls ?? []),
                {
                  tool_name: ev.tool_name!,
                  tool_title:
                    ev.tool_title ||
                    toolTitleMap.get(ev.tool_name!) ||
                    ev.tool_name!,
                  tool_category: ev.tool_category,
                  status: 'running',
                },
              ],
            }))
          }
          break
        case 'tool_end':
          if (ev.tool_call) {
            patchAssistant((cur) => {
              const list = [...(cur.toolCalls ?? [])]
              const idx = list.findIndex(
                (x) =>
                  x.tool_name === ev.tool_call!.tool_name &&
                  x.status === 'running'
              )
              if (idx >= 0) {
                list[idx] = ev.tool_call!
              } else {
                list.push(ev.tool_call!)
              }
              return { ...cur, toolCalls: list }
            })
          }
          break
        case 'pending_action':
          if (ev.pending_action) {
            patchAssistant((cur) => ({
              ...cur,
              pendingActions: [
                ...(cur.pendingActions ?? []),
                ev.pending_action!,
              ],
            }))
          }
          break
        case 'done':
          if (ev.result) {
            const r = ev.result
            if (r.session_id) setSessionId(r.session_id)
            patchAssistant((cur) => ({
              ...cur,
              streaming: false,
              content: cur.content || r.reply,
              activeModel: r.active_model || cur.activeModel,
              fallbackUsed: r.fallback_used ?? cur.fallbackUsed,
              routeAttempts: r.route_attempts ?? cur.routeAttempts,
              toolCalls: r.tool_calls?.length ? r.tool_calls : cur.toolCalls,
              pendingActions: r.pending_actions?.length
                ? r.pending_actions
                : cur.pendingActions,
              plan: r.plan?.length ? r.plan : cur.plan,
            }))
          } else {
            patchAssistant((cur) => ({ ...cur, streaming: false }))
          }
          void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
          break
        case 'error':
          if (ev.message) {
            toast.error(ev.message)
            patchAssistant((cur) => ({
              ...cur,
              streaming: false,
              content: cur.content || ev.message!,
            }))
          }
          void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
          break
      }
    },
    [qc, toolTitleMap]
  )

  const attachRunningSession = useCallback(
    async (sid: string, targetMsgId: string) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller
      attachedSessionRef.current = sid
      setIsStreaming(true)

      try {
        await apiGetStream<AgentStreamEvent>(
          `/api/v1/agent/sessions/${encodeURIComponent(sid)}/stream`,
          (ev) => applyStreamEvent(ev, targetMsgId),
          controller.signal
        )
        if (!controller.signal.aborted) {
          const detail = await apiGet<AgentSessionDetail>(
            `/api/v1/agent/sessions/${encodeURIComponent(sid)}`
          )
          setTurns(detail.messages.map(messageToTurn))
        }
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          // ignore silent detach errors
        }
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
          setIsStreaming(false)
          void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
        }
      }
    },
    [applyStreamEvent, qc]
  )

  const loadSession = useCallback(
    async (sid: string) => {
      if (!sid) return
      abortRef.current?.abort()
      abortRef.current = null
      setIsStreaming(false)
      setSessionId(sid)
      setLoadingSessionId(sid)
      setSessionsDrawerOpen(false)

      try {
        const detail = await apiGet<AgentSessionDetail>(
          `/api/v1/agent/sessions/${encodeURIComponent(sid)}`
        )
        setExecutionMode(
          detail.session.execution_mode === 'direct' ? 'direct' : 'plan'
        )
        if (detail.session.model_id) {
          setSelectedModelId(detail.session.model_id)
        }
        const loadedTurns = detail.messages.map(messageToTurn)
        setTurns(loadedTurns)
        requestAnimationFrame(() => scrollToBottom(false))

        if (detail.active_run) {
          const streamingTurn = [...loadedTurns]
            .reverse()
            .find((m) => m.role === 'assistant')
          if (streamingTurn) {
            void attachRunningSession(sid, streamingTurn.id)
          }
        }
      } catch {
        setSessionId('')
        setTurns([])
      } finally {
        setLoadingSessionId((cur) => (cur === sid ? null : cur))
      }
    },
    [attachRunningSession, scrollToBottom]
  )

  const initialLoadedRef = useRef(false)
  useEffect(() => {
    if (initialLoadedRef.current) return
    initialLoadedRef.current = true
    if (pendingRequest) return
    if (sessionId) {
      const sid = sessionId
      queueMicrotask(() => {
        if (!abortRef.current) {
          void loadSession(sid)
        }
      })
    }
  }, [loadSession, pendingRequest, sessionId])

  const renameSessionMut = useMutation({
    mutationFn: ({ id, title }: { id: string; title: string }) =>
      apiPatch<AgentSession>(
        `/api/v1/agent/sessions/${encodeURIComponent(id)}`,
        { title }
      ),
    onSuccess: () => {
      setRenamingId(null)
      void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const deleteSessionMut = useMutation({
    mutationFn: (id: string) =>
      apiDelete(`/api/v1/agent/sessions/${encodeURIComponent(id)}`),
    onSuccess: (_data, id) => {
      if (id === sessionId) {
        abortRef.current?.abort()
        setIsStreaming(false)
        setSessionId('')
        setTurns([])
      }
      setDeleteSessionTarget(null)
      void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
      toast.success(t('agent.sessionDeleted'))
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const resolveActionMut = useMutation({
    mutationFn: ({
      actionId,
      decision,
    }: {
      actionId: string
      decision: 'confirm' | 'reject'
    }) =>
      apiPost<{
        action: AgentPendingAction
        message: string
        continued?: boolean
        session_id?: string
        continuation_message_id?: string
      }>(`/api/v1/agent/actions/${actionId}/${decision}`),
    onSuccess: (resp, vars) => {
      toast.success(resp.message)
      const nextTraceStatus: 'ok' | 'error' =
        vars.decision === 'confirm' ? 'ok' : 'error'
      const nextTraceSummary =
        resp.action.result ||
        (vars.decision === 'confirm'
          ? t('agent.approvedTag')
          : t('agent.rejectedTag'))
      setTurns((prev) => {
        const updated = prev.map((turn) => {
          const hasAct = turn.pendingActions?.some(
            (a) => a.id === vars.actionId
          )
          if (!hasAct) return turn
          let patchedTrace = false
          return {
            ...turn,
            pendingActions: turn.pendingActions?.map((a) =>
              a.id === vars.actionId ? resp.action : a
            ),
            toolCalls: turn.toolCalls?.map((tc) => {
              if (
                !patchedTrace &&
                tc.tool_name === resp.action.tool_name &&
                tc.status === 'pending_approval'
              ) {
                patchedTrace = true
                return {
                  ...tc,
                  status: nextTraceStatus,
                  summary: nextTraceSummary,
                }
              }
              return tc
            }),
          }
        })
        if (resp.continued && resp.continuation_message_id) {
          return [
            ...updated,
            {
              id: resp.continuation_message_id,
              role: 'assistant' as const,
              content: '',
              streaming: true,
            },
          ]
        }
        return updated
      })
      void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
      void qc.invalidateQueries({ queryKey: ['dyn-records'] })
      void qc.invalidateQueries({ queryKey: ['stats-overview'] })
      if (
        resp.continued &&
        resp.session_id &&
        resp.continuation_message_id
      ) {
        requestAnimationFrame(() => scrollToBottom(true))
        void attachRunningSession(
          resp.session_id,
          resp.continuation_message_id
        )
      }
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const handleFiles = useCallback(
    async (files: FileList | File[]) => {
      const list = Array.from(files)
      if (list.length === 0) return
      const next: PendingAttachment[] = []
      for (const f of list.slice(0, MAX_ATTACHMENTS)) {
        if (f.type.startsWith('image/')) {
          if (f.size > MAX_IMAGE_SIZE_BYTES) {
            toast.error(t('agent.imageTooLarge', { name: f.name }))
            continue
          }
          try {
            const dataUrl = await readFileAsDataURL(
              f,
              t('agent.readFileFailed')
            )
            next.push({
              kind: 'image',
              size: f.size,
              image: {
                name: f.name || `pasted-image-${Date.now()}.png`,
                mime_type: f.type,
                data_url: dataUrl,
              },
            })
          } catch {
            toast.error(t('agent.imageReadFailed', { name: f.name }))
          }
        } else {
          if (f.size > MAX_FILE_SIZE_BYTES) {
            toast.error(t('agent.fileTooLarge', { name: f.name }))
            continue
          }
          let content: string | undefined
          if (isTextLikeFile(f) && f.size <= MAX_TEXT_READ_BYTES) {
            try {
              content = (await f.text()).slice(0, 60_000)
            } catch {
              content = undefined
            }
          }
          next.push({
            kind: 'file',
            file: {
              name: f.name || `attachment-${Date.now()}`,
              mime_type: f.type || 'application/octet-stream',
              size: f.size,
              content,
            },
          })
        }
      }
      if (next.length > 0) {
        setAttachments((prev) => [...prev, ...next].slice(0, MAX_ATTACHMENTS))
      }
    },
    [t]
  )

  const startNewSession = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
    setSessionId('')
    setTurns([])
    setSessionsDrawerOpen(false)
  }, [])

  const stopStreaming = useCallback(() => {
    const sid = sessionId || attachedSessionRef.current
    if (sid) {
      void apiPost(`/api/v1/agent/sessions/${encodeURIComponent(sid)}/cancel`)
    }
    abortRef.current?.abort()
    abortRef.current = null
    setIsStreaming(false)
    setTurns((prev) =>
      prev.map((turn) =>
        turn.streaming
          ? {
              ...turn,
              streaming: false,
              content: turn.content || t('agent.stoppedGeneration'),
            }
          : turn
      )
    )
    void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
  }, [qc, sessionId, t])

  const sendMessage = useCallback(
    async (
      raw: string,
      explicitAttachments?: PendingAttachment[],
      opts?: { forceNewSession?: boolean }
    ) => {
      const text = raw.trim()
      const items = explicitAttachments ?? attachments
      const imgs = items
        .filter(
          (a): a is Extract<PendingAttachment, { kind: 'image' }> =>
            a.kind === 'image'
        )
        .map((a) => a.image)
      const files = items
        .filter(
          (a): a is Extract<PendingAttachment, { kind: 'file' }> =>
            a.kind === 'file'
        )
        .map((a) => a.file)

      if ((!text && imgs.length === 0 && files.length === 0) || isStreaming) {
        return
      }

      const forceNew = Boolean(opts?.forceNewSession)
      const targetSessionId = forceNew ? '' : sessionId
      if (forceNew) {
        abortRef.current?.abort()
        abortRef.current = null
        setSessionId('')
        setSelectedTurnId(null)
      }

      const userTurnId = `u-${Date.now()}`
      const assistantTurnId = `a-${Date.now() + 1}`

      const newTurns: ChatTurn[] = [
        {
          id: userTurnId,
          role: 'user',
          content:
            text ||
            (imgs.length > 0
              ? t('agent.sentImages')
              : t('agent.sentAttachments')),
          images: imgs.length > 0 ? imgs : undefined,
          files: files.length > 0 ? files : undefined,
        },
        {
          id: assistantTurnId,
          role: 'assistant',
          content: '',
          reasoning: '',
          streaming: true,
        },
      ]
      setTurns((prev) => (forceNew ? newTurns : [...prev, ...newTurns]))
      setInput('')
      if (!explicitAttachments) setAttachments([])
      setIsStreaming(true)
      stickToBottomRef.current = true
      requestAnimationFrame(() => scrollToBottom(false))

      const controller = new AbortController()
      abortRef.current = controller

      try {
        await apiPostStream<AgentStreamEvent>(
          '/api/v1/agent/chat/stream',
          {
            session_id: targetSessionId || undefined,
            model_id:
              selectedModelId !== AUTO_MODEL_VALUE
                ? selectedModelId
                : undefined,
            execution_mode: executionMode,
            message: text,
            images: imgs.length > 0 ? imgs : undefined,
            files: files.length > 0 ? files : undefined,
            context: { route: pathname },
          },
          (ev) =>
            applyStreamEvent(ev, assistantTurnId, (sid) => {
              attachedSessionRef.current = sid
            }),
          controller.signal
        )
        setTurns((prev) =>
          prev.map((turn) =>
            turn.streaming ? { ...turn, streaming: false } : turn
          )
        )
      } catch (err) {
        if ((err as Error).name === 'AbortError') return
        const msg =
          err instanceof Error ? err.message : t('agent.requestFailed')
        toast.error(msg)
        setTurns((prev) =>
          prev.map((turn) =>
            turn.id === assistantTurnId
              ? { ...turn, streaming: false, content: turn.content || msg }
              : turn
          )
        )
      } finally {
        if (abortRef.current === controller) {
          abortRef.current = null
        }
        setIsStreaming(false)
        void qc.invalidateQueries({ queryKey: ['agent-sessions'] })
      }
    },
    [
      applyStreamEvent,
      attachments,
      executionMode,
      isStreaming,
      pathname,
      qc,
      scrollToBottom,
      selectedModelId,
      sessionId,
      t,
    ]
  )

  useEffect(() => {
    if (!pendingRequest) return
    let active = true
    const req = pendingRequest
    queueMicrotask(() => {
      if (!active) return
      consumePendingRequest()
      void sendMessage(req.prompt, [], {
        forceNewSession: Boolean(req.newSession),
      })
    })
    return () => {
      active = false
    }
  }, [pendingRequest, consumePendingRequest, sendMessage])

  useEffect(() => {
    if (stickToBottomRef.current) {
      scrollToBottom(false)
    }
  }, [turns, isStreaming, scrollToBottom])

  const handleScroll = () => {
    const el = listRef.current
    if (!el) return
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight
    const nearBottom = distance < 100
    stickToBottomRef.current = nearBottom
    setShowScrollBottom(!nearBottom && turns.length > 0)
  }

  const quickPrompts = [
    t('agent.quickPrompt1'),
    t('agent.quickPrompt2'),
    t('agent.quickPrompt3'),
    t('agent.quickPrompt4'),
  ]

  const status = statusQuery.data
  const enabledModels = status?.models ?? []
  const sessions = sessionsQuery.data ?? []
  const runningCount = sessions.filter((s) => s.status === 'running').length

  const inspectedTurn = useMemo(() => {
    if (selectedTurnId) {
      const found = turns.find(
        (turn) =>
          turn.id === selectedTurnId &&
          ((turn.plan?.length ?? 0) > 0 || (turn.toolCalls?.length ?? 0) > 0)
      )
      if (found) return found
    }
    for (let i = turns.length - 1; i >= 0; i--) {
      const turn = turns[i]
      if (
        turn.role === 'assistant' &&
        ((turn.plan?.length ?? 0) > 0 || (turn.toolCalls?.length ?? 0) > 0)
      ) {
        return turn
      }
    }
    return null
  }, [selectedTurnId, turns])

  const hasExecutionActivity = Boolean(inspectedTurn)
  const showRightInspector = inspectorOpen && hasExecutionActivity

  const sessionRailNode = (
    <AgentSessionRail
      sessions={sessions}
      sessionId={sessionId}
      isLoading={sessionsQuery.isLoading}
      error={sessionsQuery.error}
      onRetry={() => void sessionsQuery.refetch()}
      loadingSessionId={loadingSessionId}
      renamingId={renamingId}
      renameDraft={renameDraft}
      onRenameDraftChange={setRenameDraft}
      onStartRename={(id, title) => {
        setRenamingId(id)
        setRenameDraft(title)
      }}
      onCancelRename={() => setRenamingId(null)}
      onSubmitRename={(id, title) => renameSessionMut.mutate({ id, title })}
      onSelectSession={(id) => void loadSession(id)}
      onNewSession={startNewSession}
      onRequestDelete={setDeleteSessionTarget}
    />
  )

  return (
    <div
      data-fullscreen={fullscreen ? 'true' : 'false'}
      onPaste={(e) => {
        const files = extractClipboardFiles(e.clipboardData)
        if (files.length > 0) {
          e.preventDefault()
          void handleFiles(files)
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('Files')) {
          e.preventDefault()
          setIsDragging(true)
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) {
          setIsDragging(false)
        }
      }}
      onDrop={(e) => {
        if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
          e.preventDefault()
          setIsDragging(false)
          void handleFiles(e.dataTransfer.files)
        }
      }}
      className={cn(
        'relative flex min-h-0 overflow-hidden bg-card text-card-foreground',
        fullscreen ? 'fixed inset-0 z-50 h-dvh w-screen' : 'h-full w-full',
        !embedded && !fullscreen && 'border-s border-border shadow-float',
        isDragging && 'ring-2 ring-inset ring-primary/50'
      )}
    >
      {isDragging && (
        <div className='pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-primary/5 backdrop-blur-[1px]'>
          <div className='rounded-xl border border-dashed border-primary bg-card px-5 py-3 text-xs font-medium text-primary shadow-sm'>
            {t('agent.dropFilesHint')}
          </div>
        </div>
      )}

      {(embedded || fullscreen) && (
        <div className='hidden h-full w-56 shrink-0 border-e border-border md:block'>
          {sessionRailNode}
        </div>
      )}
      {!(embedded || fullscreen) && sessionsDrawerOpen && (
        <div className='absolute inset-y-0 start-0 z-30 flex w-64 flex-col border-e border-border bg-card shadow-float'>
          {sessionRailNode}
        </div>
      )}
      {!(embedded || fullscreen) && sessionsDrawerOpen && (
        <button
          type='button'
          aria-label={t('agent.closeSessionList')}
          onClick={() => setSessionsDrawerOpen(false)}
          className='absolute inset-0 z-20 bg-foreground/15'
        />
      )}

      {/* Main Chat Column */}
      <div className='relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden'>
        <div className='flex h-13 shrink-0 items-center justify-between gap-2 border-b border-border px-4'>
          <div className='flex min-w-0 items-center gap-2.5'>
            <AssistantAvatar className='size-7' />
            <div className='min-w-0'>
              <div className='flex items-center gap-1.5'>
                <h2 className='truncate text-sm font-semibold'>
                  {t('agent.title')}
                </h2>
                {status && (
                  <Badge
                    variant={status.llm_configured ? 'success' : 'info'}
                    className='hidden max-w-[160px] truncate text-[10px] sm:inline-flex'
                  >
                    {status.llm_configured
                      ? status.active_model?.name || status.model || 'AI'
                      : t('agent.builtinTag')}
                  </Badge>
                )}
              </div>
              {status && (
                <p className='truncate text-[11px] text-muted-foreground'>
                  {t('agent.toolsAvailable', { count: status.tools.length })}
                  {' · '}
                  {t('agent.bgPersistentHint')}
                </p>
              )}
            </div>
          </div>

          <div className='flex shrink-0 items-center gap-1'>
            {!(embedded || fullscreen) && (
              <Button
                type='button'
                variant={sessionsDrawerOpen ? 'secondary' : 'ghost'}
                size='icon'
                className={cn(
                  'relative size-7',
                  sessionsDrawerOpen
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title={t('agent.historySessions')}
                aria-label={t('agent.historySessions')}
                onClick={() => setSessionsDrawerOpen((v) => !v)}
              >
                <History className='size-4' />
                {runningCount > 0 && (
                  <span className='absolute top-1 right-1 size-1.5 animate-pulse rounded-full bg-primary' />
                )}
              </Button>
            )}
            {hasExecutionActivity && (
              <Button
                type='button'
                variant={inspectorOpen ? 'secondary' : 'ghost'}
                size='icon'
                className={cn(
                  'size-7',
                  inspectorOpen
                    ? 'text-primary'
                    : 'text-muted-foreground hover:text-foreground'
                )}
                title={
                  inspectorOpen
                    ? t('agent.collapseInspector')
                    : t('agent.expandInspector')
                }
                aria-label={
                  inspectorOpen
                    ? t('agent.collapseInspector')
                    : t('agent.expandInspector')
                }
                onClick={() => setInspectorOpen((v) => !v)}
              >
                <PanelRight className='size-4' />
              </Button>
            )}
            <Button
              type='button'
              variant='ghost'
              size='icon'
              className='size-7 text-muted-foreground hover:text-foreground'
              title={
                fullscreen ? t('agent.exitFullscreen') : t('agent.fullscreen')
              }
              aria-label={
                fullscreen ? t('agent.exitFullscreen') : t('agent.fullscreen')
              }
              onClick={() => {
                setSessionsDrawerOpen(false)
                setFullscreen((prev) => !prev)
              }}
            >
              {fullscreen ? (
                <Minimize2 className='size-3.5' />
              ) : (
                <Maximize2 className='size-3.5' />
              )}
            </Button>
            {onClose && (
              <Button
                type='button'
                variant='ghost'
                size='icon'
                className='size-7 text-muted-foreground hover:text-foreground'
                aria-label={t('common.close')}
                onClick={() => {
                  setFullscreen(false)
                  onClose()
                }}
              >
                <X className='size-4' />
              </Button>
            )}
          </div>
        </div>

        <div
          ref={listRef}
          onScroll={handleScroll}
          className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-5'
        >
          <div className='w-full space-y-5'>
            <AgentMessageList
              turns={turns}
              status={status}
              canConfigureModels={canConfigureModels}
              userDisplayName={userDisplayName}
              userAvatarSrc={userAvatarSrc}
              userInitials={userInitials}
              quickPrompts={quickPrompts}
              onSelectQuickPrompt={(q) => void sendMessage(q, [])}
              resolvingActionId={
                resolveActionMut.isPending
                  ? resolveActionMut.variables?.actionId
                  : undefined
              }
              resolvingDecision={
                resolveActionMut.isPending
                  ? resolveActionMut.variables?.decision
                  : undefined
              }
              toolParamSpecsMap={toolParamSpecsMap}
              onResolveAction={(actionId, decision) =>
                resolveActionMut.mutate({ actionId, decision })
              }
            />
          </div>
        </div>

        {showScrollBottom && (
          <div className='pointer-events-none absolute inset-x-0 bottom-[132px] z-10 flex justify-center'>
            <button
              type='button'
              onClick={() => scrollToBottom(true)}
              aria-label={t('agent.scrollToBottom')}
              className='pointer-events-auto flex size-8 items-center justify-center rounded-full border border-border bg-card text-foreground shadow-md transition-colors duration-150 hover:border-border-strong hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
            >
              <ArrowDown className='size-4' />
            </button>
          </div>
        )}

        <AgentComposer
          input={input}
          onInputChange={setInput}
          attachments={attachments}
          onRemoveAttachment={(idx) =>
            setAttachments((prev) => prev.filter((_, i) => i !== idx))
          }
          onFilesSelected={(files) => void handleFiles(files)}
          executionMode={executionMode}
          onExecutionModeChange={setExecutionMode}
          enabledModels={enabledModels}
          selectedModelId={selectedModelId}
          onSelectModel={setSelectedModelId}
          isStreaming={isStreaming}
          onSend={() => void sendMessage(input)}
          onStop={stopStreaming}
        />
      </div>

      {showRightInspector && inspectedTurn && (
        <AgentInspector
          turn={inspectedTurn}
          toolTitleMap={toolTitleMap}
          toolParamSpecsMap={toolParamSpecsMap}
          onClose={() => setInspectorOpen(false)}
        />
      )}

      <ConfirmDialog
        open={!!deleteSessionTarget}
        onOpenChange={(open) => {
          if (!open && !deleteSessionMut.isPending) setDeleteSessionTarget(null)
        }}
        title={t('agent.confirmDeleteSessionTitle')}
        desc={t('agent.confirmDeleteSessionDesc', {
          title: deleteSessionTarget?.title ?? '',
        })}
        confirmText={t('common.delete')}
        destructive
        isLoading={deleteSessionMut.isPending}
        handleConfirm={() => {
          if (deleteSessionTarget) {
            deleteSessionMut.mutate(deleteSessionTarget.id)
          }
        }}
      />
    </div>
  )
}

export function AgentCopilotDrawer() {
  const { open, setOpen } = useAgentCopilot()
  const { open: sidebarOpen, setOpen: setSidebarOpen, isMobile } = useSidebar()
  const wasSidebarOpenRef = useRef<boolean | null>(null)
  const prevOpenRef = useRef(false)

  useEffect(() => {
    if (isMobile) {
      prevOpenRef.current = open
      return
    }
    if (open && !prevOpenRef.current) {
      wasSidebarOpenRef.current = sidebarOpen
      if (sidebarOpen) {
        setSidebarOpen(false)
      }
    } else if (!open && prevOpenRef.current) {
      if (wasSidebarOpenRef.current === true) {
        setSidebarOpen(true)
      }
      wasSidebarOpenRef.current = null
    }
    prevOpenRef.current = open
  }, [isMobile, open, setSidebarOpen, sidebarOpen])

  if (!open) return null

  return (
    <aside className='fixed inset-y-0 end-0 z-50 w-full md:sticky md:top-0 md:z-20 md:h-svh md:w-1/2 md:min-w-[420px] md:shrink-0'>
      <AgentCopilotPanel onClose={() => setOpen(false)} />
    </aside>
  )
}
