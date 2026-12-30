import { createFileRoute } from '@tanstack/react-router'
import { AIModelsPage } from '@/features/agent/model-settings-page'

export const Route = createFileRoute('/_authenticated/ai-models')({
  component: AIModelsPage,
})
