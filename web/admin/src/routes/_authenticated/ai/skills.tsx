import { createFileRoute } from '@tanstack/react-router'
import { AISkillsPage } from '@/features/agent/ai-skills-page'

export const Route = createFileRoute('/_authenticated/ai/skills')({
  component: AISkillsPage,
})
