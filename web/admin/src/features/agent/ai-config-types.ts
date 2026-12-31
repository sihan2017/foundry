export interface AIAgent {
  id: string
  tenant_id: string
  code: string
  name: string
  description: string
  system_prompt: string
  default_model_id: string | null
  skill_codes: string[]
  tool_names: string[]
  enabled: boolean
  created_at: string
  updated_at: string
}

export interface AISkill {
  id: string
  tenant_id: string
  code: string
  name: string
  description: string
  content_md: string
  enabled: boolean
  created_at: string
  updated_at: string
}

export interface AIMCPServer {
  id: string
  tenant_id: string
  code: string
  name: string
  endpoint_url: string
  auth_type: 'none' | 'bearer' | 'api_key'
  auth_header: string
  has_secret: boolean
  secret_mask: string
  enabled: boolean
  last_sync_at: string | null
  last_sync_status: '' | 'ok' | 'error' | string
  last_sync_error: string
  created_at: string
  updated_at: string
}

export interface AIMCPTool {
  id: string
  tenant_id: string
  server_id: string
  server_code?: string
  server_name?: string
  qualified_name: string
  tool_name: string
  description: string
  input_schema_json: Record<string, unknown>
  risk_level: 'read' | 'confirm' | string
  enabled: boolean
  updated_at: string
}

export interface BuiltinToolItem {
  name: string
  title: string
  description: string
  category: string
  risk_level: string
  require_confirm: boolean
}

export interface MCPToolsCatalog {
  mcp_tools: AIMCPTool[]
  builtin_tools: BuiltinToolItem[]
}

export function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback
}
