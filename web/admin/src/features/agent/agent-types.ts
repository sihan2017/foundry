export interface AgentToolCallTrace {
  tool_name: string
  tool_title?: string
  tool_category?: string
  arguments?: Record<string, unknown>
  summary?: string
  status: 'ok' | 'error' | 'pending_approval' | 'running'
}

export interface AgentPlanStep {
  id: string
  title: string
  status: 'pending' | 'in_progress' | 'done' | 'failed'
  note?: string
}

export interface AgentPendingAction {
  id: string
  session_id?: string
  message_id?: string
  tool_name: string
  title: string
  description: string
  arguments: Record<string, unknown>
  status: 'pending' | 'approved' | 'rejected'
  result?: string
}

export interface AgentPublicModel {
  id: string
  code: string
  name: string
  provider: string
  model: string
  is_default: boolean
  priority: number
  context_window: number
  supports_vision: boolean
  supports_tools: boolean
  supports_reasoning: boolean
}

export interface AgentModelAttempt {
  profile_id: string
  code: string
  name: string
  model: string
  status: 'ok' | 'failed' | 'skipped'
  latency_ms: number
  error?: string
}

export interface AgentImageAttachment {
  name?: string
  mime_type?: string
  data_url?: string
  url?: string
  detail?: 'auto' | 'low' | 'high'
}

export interface AgentFileAttachment {
  name: string
  mime_type?: string
  size: number
  content?: string
}

export type PendingAttachment =
  | { kind: 'image'; image: AgentImageAttachment; size: number }
  | { kind: 'file'; file: AgentFileAttachment }

export interface AgentToolParamSpec {
  type: string
  description: string
  required?: boolean
  enum?: string[]
}

export interface AgentStatusResp {
  provider: string
  model: string
  active_model?: AgentPublicModel
  models?: AgentPublicModel[]
  fallback_count?: number
  llm_configured: boolean
  engine?: string
  tools: Array<{
    name: string
    title?: string
    description: string
    category?: string
    risk_level: 'read' | 'confirm'
    parameters?: Record<string, AgentToolParamSpec>
  }>
}

export interface AgentSession {
  id: string
  title: string
  model_id?: string
  execution_mode: 'plan' | 'direct'
  status: 'idle' | 'running' | 'awaiting_approval' | 'failed'
  plan?: AgentPlanStep[]
  last_error?: string
  message_count?: number
  created_at: string
  updated_at: string
}

export interface AgentSessionMessage {
  id: string
  session_id: string
  seq: number
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  model_name?: string
  fallback_used?: boolean
  status: 'streaming' | 'done' | 'error' | 'cancelled'
  images?: AgentImageAttachment[]
  files?: AgentFileAttachment[]
  tool_calls?: AgentToolCallTrace[]
  pending_actions?: AgentPendingAction[]
  plan?: AgentPlanStep[]
  created_at: string
}

export interface AgentSessionDetail {
  session: AgentSession
  messages: AgentSessionMessage[]
  active_run: boolean
}

export interface AgentChatResp {
  session_id: string
  reply: string
  engine_mode: 'llm_routed' | 'builtin_tools'
  active_model?: string
  active_model_id?: string
  fallback_used?: boolean
  route_attempts?: AgentModelAttempt[]
  tool_calls?: AgentToolCallTrace[]
  pending_actions?: AgentPendingAction[]
  plan?: AgentPlanStep[]
}

export interface AgentStreamEvent {
  type:
    | 'session'
    | 'meta'
    | 'reasoning'
    | 'content'
    | 'plan_update'
    | 'tool_start'
    | 'tool_end'
    | 'pending_action'
    | 'done'
    | 'error'
  session_id?: string
  message_id?: string
  title?: string
  execution_mode?: 'plan' | 'direct'
  model?: string
  fallback_used?: boolean
  delta?: string
  tool_name?: string
  tool_title?: string
  tool_category?: string
  tool_call?: AgentToolCallTrace
  pending_action?: AgentPendingAction
  plan?: AgentPlanStep[]
  result?: AgentChatResp
  message?: string
}

export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  content: string
  reasoning?: string
  streaming?: boolean
  images?: AgentImageAttachment[]
  files?: AgentFileAttachment[]
  activeModel?: string
  fallbackUsed?: boolean
  routeAttempts?: AgentModelAttempt[]
  toolCalls?: AgentToolCallTrace[]
  pendingActions?: AgentPendingAction[]
  plan?: AgentPlanStep[]
}

export const ACTIVE_SESSION_STORAGE_KEY = 'foundry_agent_active_session'
export const AUTO_MODEL_VALUE = '__auto__'
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024
export const MAX_TEXT_READ_BYTES = 2 * 1024 * 1024
export const MAX_ATTACHMENTS = 6

const TEXT_EXTENSIONS = new Set([
  'txt',
  'md',
  'markdown',
  'csv',
  'tsv',
  'json',
  'jsonl',
  'yaml',
  'yml',
  'xml',
  'html',
  'htm',
  'css',
  'js',
  'jsx',
  'ts',
  'tsx',
  'go',
  'py',
  'java',
  'rs',
  'sql',
  'sh',
  'bash',
  'zsh',
  'log',
  'ini',
  'conf',
  'toml',
  'env',
])

export function readStoredSessionId(): string {
  try {
    return window.localStorage.getItem(ACTIVE_SESSION_STORAGE_KEY) || ''
  } catch {
    return ''
  }
}

export function writeStoredSessionId(id: string) {
  try {
    if (id) {
      window.localStorage.setItem(ACTIVE_SESSION_STORAGE_KEY, id)
    } else {
      window.localStorage.removeItem(ACTIVE_SESSION_STORAGE_KEY)
    }
  } catch {
    // ignore storage errors
  }
}

export function isTextLikeFile(file: File): boolean {
  if (
    file.type.startsWith('text/') ||
    file.type === 'application/json' ||
    file.type === 'application/xml' ||
    file.type === 'application/javascript' ||
    file.type === 'application/x-yaml'
  ) {
    return true
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? ''
  return TEXT_EXTENSIONS.has(ext)
}

export function readFileAsDataURL(
  file: File,
  errorText: string
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result || ''))
    reader.onerror = () => reject(new Error(errorText))
    reader.readAsDataURL(file)
  })
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function extractClipboardFiles(dt: DataTransfer | null): File[] {
  if (!dt) return []
  const files: File[] = []
  if (dt.items && dt.items.length > 0) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === 'file') {
        const f = item.getAsFile()
        if (f) files.push(f)
      }
    }
  }
  if (files.length === 0 && dt.files && dt.files.length > 0) {
    files.push(...Array.from(dt.files))
  }
  return files
}

export function messageToTurn(m: AgentSessionMessage): ChatTurn {
  return {
    id: m.id,
    role: m.role,
    content: m.content,
    reasoning: m.reasoning || undefined,
    streaming: m.status === 'streaming',
    images: m.images?.length ? m.images : undefined,
    files: m.files?.length ? m.files : undefined,
    activeModel: m.model_name || undefined,
    fallbackUsed: m.fallback_used,
    toolCalls: m.tool_calls?.length ? m.tool_calls : undefined,
    pendingActions: m.pending_actions?.length ? m.pending_actions : undefined,
    plan: m.plan?.length ? m.plan : undefined,
  }
}
