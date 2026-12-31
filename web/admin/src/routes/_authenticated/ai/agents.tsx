import { createFileRoute } from '@tanstack/react-router'
import { AIAgentsPage } from '@/features/agent/ai-agents-page'

export const Route = createFileRoute('/_authenticated/ai/agents')({
  component: AIAgentsPage,
})
