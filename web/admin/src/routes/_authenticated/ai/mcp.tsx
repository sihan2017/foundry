import { createFileRoute } from '@tanstack/react-router'
import { AIMcpPage } from '@/features/agent/ai-mcp-page'

export const Route = createFileRoute('/_authenticated/ai/mcp')({
  component: AIMcpPage,
})
