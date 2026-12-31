import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { Bot, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format-date'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { TopBarActions } from '@/components/top-bar-actions'
import { PageHeader, RowActions } from '@/components/workspace'
import { AIAgentDrawer, type AIAgentFormPayload } from './ai-agent-drawer'
import type { AIAgent, AISkill, MCPToolsCatalog } from './ai-config-types'
import type { AgentModelProfile } from './model-settings-types'

export function AIAgentsPage() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const canWrite = useAuthStore((s) =>
    s.auth.hasPermission('agent:ai_agent:write')
  )
  const canReadSkills = useAuthStore((s) =>
    s.auth.hasPermission('agent:ai_skill:read')
  )
  const canReadTools = useAuthStore((s) =>
    s.auth.hasPermission('agent:mcp:read')
  )
  const canReadModels = useAuthStore((s) =>
    s.auth.hasPermission('agent:model:read')
  )

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<AIAgent | null>(null)
  const [deleting, setDeleting] = useState<AIAgent | null>(null)

  const agentsQuery = useQuery({
    queryKey: ['ai-config', 'agents'],
    queryFn: () => apiGet<AIAgent[]>('/api/v1/ai/agents'),
  })
  const skillsQuery = useQuery({
    queryKey: ['ai-config', 'skills'],
    queryFn: () => apiGet<AISkill[]>('/api/v1/ai/skills'),
    enabled: canReadSkills,
  })
  const toolsQuery = useQuery({
    queryKey: ['ai-config', 'tools-catalog'],
    queryFn: () => apiGet<MCPToolsCatalog>('/api/v1/ai/mcp/tools'),
    enabled: canReadTools,
  })
  const modelsQuery = useQuery({
    queryKey: ['ai-config', 'models'],
    queryFn: () => apiGet<AgentModelProfile[]>('/api/v1/agent/models'),
    enabled: canReadModels,
  })

  const invalidate = () =>
    qc.invalidateQueries({ queryKey: ['ai-config', 'agents'] })

  const saveMut = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id?: string
      payload: AIAgentFormPayload
    }) =>
      id
        ? apiPut<AIAgent>(`/api/v1/ai/agents/${id}`, payload)
        : apiPost<AIAgent>('/api/v1/ai/agents', payload),
    onSuccess: () => {
      toast.success(t('common.saved'))
      void invalidate()
      setDrawerOpen(false)
      setEditing(null)
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t('aiConfig.saveFailed')
      ),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/api/v1/ai/agents/${id}`),
    onSuccess: () => {
      toast.success(t('common.deleted'))
      setDeleting(null)
      void invalidate()
    },
    onError: (err) =>
      toast.error(
        err instanceof Error ? err.message : t('aiConfig.saveFailed')
      ),
  })

  const models = modelsQuery.data ?? []
  const modelName = (id: string | null) =>
    id
      ? (models.find((m) => m.id === id)?.name ?? id)
      : t('aiConfig.noDefaultModel')

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>
      <Main className='space-y-3'>
        <PageHeader
          title={t('aiConfig.agentsTitle')}
          description={t('aiConfig.agentsDesc')}
          actions={
            canWrite ? (
              <Button
                size='sm'
                onClick={() => {
                  setEditing(null)
                  setDrawerOpen(true)
                }}
              >
                <Plus className='size-4' />
                {t('aiConfig.createAgent')}
              </Button>
            ) : undefined
          }
        />

        <QueryState
          isLoading={agentsQuery.isLoading}
          isFetching={agentsQuery.isFetching}
          error={agentsQuery.isError ? agentsQuery.error : null}
          onRetry={() => void agentsQuery.refetch()}
          isEmpty={(agentsQuery.data ?? []).length === 0}
          emptyText={t('aiConfig.emptyAgents')}
          emptyDescription={t('aiConfig.emptyAgentsDesc')}
          emptyAction={
            canWrite ? (
              <Button
                size='sm'
                variant='outline'
                onClick={() => {
                  setEditing(null)
                  setDrawerOpen(true)
                }}
              >
                <Plus className='size-4' />
                {t('aiConfig.createAgent')}
              </Button>
            ) : undefined
          }
        >
          <div className='overflow-hidden rounded-lg border border-border bg-card shadow-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('aiConfig.name')}</TableHead>
                  <TableHead>{t('aiConfig.code')}</TableHead>
                  <TableHead>{t('aiConfig.defaultModel')}</TableHead>
                  <TableHead>{t('aiConfig.bindings')}</TableHead>
                  <TableHead>{t('aiConfig.enabled')}</TableHead>
                  <TableHead>{t('common.updatedAt')}</TableHead>
                  <TableHead className='text-end'>
                    {t('common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(agentsQuery.data ?? []).map((a) => (
                  <TableRow key={a.id}>
                    <TableCell>
                      <div className='flex items-center gap-2 font-medium'>
                        <Bot className='size-4 text-muted-foreground' />
                        <span>{a.name}</span>
                      </div>
                      {a.description ? (
                        <p className='mt-0.5 line-clamp-1 max-w-xs text-xs text-muted-foreground'>
                          {a.description}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {a.code}
                    </TableCell>
                    <TableCell className='text-xs'>
                      {modelName(a.default_model_id)}
                    </TableCell>
                    <TableCell>
                      <div className='flex flex-wrap gap-1'>
                        <Badge variant='secondary'>
                          {t('aiConfig.skillCount', {
                            count: a.skill_codes.length,
                          })}
                        </Badge>
                        <Badge variant='outline'>
                          {t('aiConfig.toolCount', {
                            count: a.tool_names.length,
                          })}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={a.enabled ? 'enabled' : 'disabled'}
                        label={
                          a.enabled
                            ? t('aiConfig.enabledShort')
                            : t('aiConfig.disabledShort')
                        }
                      />
                    </TableCell>
                    <TableCell className='text-xs text-muted-foreground'>
                      {a.updated_at ? formatDateTime(a.updated_at) : '—'}
                    </TableCell>
                    <TableCell>
                      <div className='flex justify-end'>
                        {canWrite ? (
                          <RowActions
                            items={[
                              {
                                key: 'edit',
                                label: t('common.edit'),
                                icon: <Pencil />,
                                onSelect: () => {
                                  setEditing(a)
                                  setDrawerOpen(true)
                                },
                              },
                              {
                                key: 'delete',
                                label: t('common.delete'),
                                icon: <Trash2 />,
                                destructive: true,
                                onSelect: () => setDeleting(a),
                              },
                            ]}
                          />
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </QueryState>
      </Main>

      {drawerOpen ? (
        <AIAgentDrawer
          open={drawerOpen}
          onOpenChange={(open) => {
            setDrawerOpen(open)
            if (!open) setEditing(null)
          }}
          agent={editing}
          models={models}
          skills={skillsQuery.data ?? []}
          mcpTools={toolsQuery.data?.mcp_tools ?? []}
          builtinTools={toolsQuery.data?.builtin_tools ?? []}
          saving={saveMut.isPending}
          onSubmit={(payload) => saveMut.mutate({ id: editing?.id, payload })}
        />
      ) : null}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        destructive
        title={t('aiConfig.deleteAgentTitle')}
        desc={t('aiConfig.deleteAgentDesc', { name: deleting?.name ?? '' })}
        cancelBtnText={t('common.cancel')}
        confirmText={t('common.delete')}
        isLoading={deleteMut.isPending}
        handleConfirm={() => {
          if (deleting) deleteMut.mutate(deleting.id)
        }}
      />
    </>
  )
}
