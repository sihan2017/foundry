export interface AgentModelProfile {
  id: string
  provider_id: string
  provider_name?: string
  provider_enabled: boolean
  code: string
  name: string
  description: string
  provider: 'openai_compatible' | 'openai' | 'azure_openai'
  base_url: string
  api_key_mask: string
  has_api_key: boolean
  model: string
  by_azure: boolean
  api_version: string
  enabled: boolean
  is_default: boolean
  priority: number
  fallback_ids: string[]
  context_window: number
  max_input_tokens?: number | null
  max_history_messages: number
  max_tokens?: number | null
  max_completion_tokens?: number | null
  temperature?: number | null
  top_p?: number | null
  presence_penalty?: number | null
  frequency_penalty?: number | null
  seed?: number | null
  timeout_seconds: number
  reasoning_effort: '' | 'low' | 'medium' | 'high'
  stop_sequences: string[]
  extra_fields?: Record<string, unknown>
  supports_vision: boolean
  supports_tools: boolean
  supports_reasoning: boolean
  image_detail: 'auto' | 'low' | 'high'
  created_at: string
  updated_at: string
}

export interface AgentModelProvider {
  id: string
  code: string
  name: string
  description: string
  protocol: 'openai_compatible' | 'openai' | 'azure_openai'
  base_url: string
  api_key_mask: string
  has_api_key: boolean
  by_azure: boolean
  api_version: string
  timeout_seconds: number
  enabled: boolean
  models: AgentModelProfile[]
  created_at: string
  updated_at: string
}

export interface TestModelResult {
  ok: boolean
  latency_ms: number
  reply?: string
  error?: string
}

export interface DiscoveredModel {
  id: string
  display_name: string
  owned_by?: string
  category: 'chat' | 'vision' | 'reasoning' | 'embedding' | 'audio' | 'image'
  context_window: number
  max_input_tokens?: number | null
  max_tokens?: number | null
  max_completion_tokens?: number | null
  temperature?: number | null
  reasoning_effort?: '' | 'low' | 'medium' | 'high'
  supports_vision: boolean
  supports_tools: boolean
  supports_reasoning: boolean
  image_detail?: 'auto' | 'low' | 'high'
  recommended: boolean
  matched_model_id?: string
  probe_source: 'metadata' | 'models_dev' | 'unknown'
}

export interface DiscoverModelsResult {
  resolved_base_url: string
  models: DiscoveredModel[]
}

export interface DiscoverModelsPayload {
  provider_id?: string
  protocol?: string
  base_url?: string
  api_key?: string
  api_version?: string
  by_azure?: boolean
}

export interface ProviderFormState {
  code: string
  name: string
  description: string
  protocol: 'openai_compatible' | 'openai' | 'azure_openai'
  base_url: string
  api_key: string
  api_version: string
  timeout_seconds: string
  enabled: boolean
}

export interface ModelFormState {
  provider_id: string
  code: string
  name: string
  description: string
  model: string
  enabled: boolean
  is_default: boolean
  priority: string
  fallback_ids: string[]
  context_window: string
  max_input_tokens: string
  max_history_messages: string
  max_tokens: string
  max_completion_tokens: string
  temperature: string
  top_p: string
  presence_penalty: string
  frequency_penalty: string
  seed: string
  timeout_seconds: string
  reasoning_effort: '' | 'low' | 'medium' | 'high'
  stop_sequences: string
  extra_fields_json: string
  supports_vision: boolean
  supports_tools: boolean
  supports_reasoning: boolean
  image_detail: 'auto' | 'low' | 'high'
}

export const PROTOCOL_I18N_KEY = {
  openai_compatible: 'aiModels.protocolOpenaiCompat',
  openai: 'aiModels.protocolOpenai',
  azure_openai: 'aiModels.protocolAzure',
} as const

export function slugifyModelCode(modelId: string): string {
  return modelId
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60)
}

export const emptyProviderForm = (): ProviderFormState => ({
  code: '',
  name: '',
  description: '',
  protocol: 'openai_compatible',
  base_url: 'https://api.openai.com/v1',
  api_key: '',
  api_version: '',
  timeout_seconds: '60',
  enabled: true,
})

export const providerToForm = (p: AgentModelProvider): ProviderFormState => ({
  code: p.code,
  name: p.name,
  description: p.description ?? '',
  protocol: p.protocol ?? 'openai_compatible',
  base_url: p.base_url ?? '',
  api_key: '',
  api_version: p.api_version ?? '',
  timeout_seconds: String(p.timeout_seconds ?? 60),
  enabled: p.enabled,
})

export const emptyModelForm = (providerId: string): ModelFormState => ({
  provider_id: providerId,
  code: '',
  name: '',
  description: '',
  model: '',
  enabled: true,
  is_default: false,
  priority: '100',
  fallback_ids: [],
  context_window: '128000',
  max_input_tokens: '',
  max_history_messages: '24',
  max_tokens: '',
  max_completion_tokens: '',
  temperature: '0.2',
  top_p: '',
  presence_penalty: '',
  frequency_penalty: '',
  seed: '',
  timeout_seconds: '',
  reasoning_effort: '',
  stop_sequences: '',
  extra_fields_json: '',
  supports_vision: false,
  supports_tools: true,
  supports_reasoning: false,
  image_detail: 'auto',
})

export const modelToForm = (m: AgentModelProfile): ModelFormState => ({
  provider_id: m.provider_id,
  code: m.code,
  name: m.name,
  description: m.description ?? '',
  model: m.model,
  enabled: m.enabled,
  is_default: m.is_default,
  priority: String(m.priority ?? 100),
  fallback_ids: m.fallback_ids ?? [],
  context_window: String(m.context_window ?? 128000),
  max_input_tokens:
    m.max_input_tokens != null ? String(m.max_input_tokens) : '',
  max_history_messages: String(m.max_history_messages ?? 24),
  max_tokens: m.max_tokens != null ? String(m.max_tokens) : '',
  max_completion_tokens:
    m.max_completion_tokens != null ? String(m.max_completion_tokens) : '',
  temperature: m.temperature != null ? String(m.temperature) : '',
  top_p: m.top_p != null ? String(m.top_p) : '',
  presence_penalty:
    m.presence_penalty != null ? String(m.presence_penalty) : '',
  frequency_penalty:
    m.frequency_penalty != null ? String(m.frequency_penalty) : '',
  seed: m.seed != null ? String(m.seed) : '',
  timeout_seconds: m.timeout_seconds ? String(m.timeout_seconds) : '',
  reasoning_effort: m.reasoning_effort ?? '',
  stop_sequences: (m.stop_sequences ?? []).join(', '),
  extra_fields_json:
    m.extra_fields && Object.keys(m.extra_fields).length > 0
      ? JSON.stringify(m.extra_fields, null, 2)
      : '',
  supports_vision: m.supports_vision,
  supports_tools: m.supports_tools,
  supports_reasoning: m.supports_reasoning,
  image_detail: m.image_detail || 'auto',
})

export function parseOptionalInt(s: string): number | null {
  const t = s.trim()
  if (!t) return null
  const n = Number.parseInt(t, 10)
  return Number.isNaN(n) ? null : n
}

export function parseOptionalFloat(s: string): number | null {
  const t = s.trim()
  if (!t) return null
  const n = Number.parseFloat(t)
  return Number.isNaN(n) ? null : n
}

export function formatContextWindow(tokens: number): string {
  if (tokens >= 1_000_000) return `${(tokens / 1_000_000).toFixed(1)}M`
  if (tokens >= 1000) return `${Math.round(tokens / 1000)}K`
  return String(tokens)
}
