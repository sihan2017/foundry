import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { Plus, Trash2, Wrench } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { QueryState } from '@/components/query-state'
import { RowActions } from '@/components/workspace'
import {
  errorMessage,
  type AIMCPServer,
  type AIMCPTool,
  type MCPToolsCatalog,
} from './ai-config-types'
import { MCPToolDrawer, type MCPToolCreatePayload } from './mcp-tool-drawer'

export function MCPToolsPanel() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const canWrite = useAuthStore((s) => s.auth.hasPermission('agent:mcp:write'))
  const canManageModel = useAuthStore((s) =>
    s.auth.hasPermission('agent:model:write')
  )

  const [serverFilter, setServerFilter] = useState('')
  const [keyword, setKeyword] = useState('')
  const [toolDrawerOpen, setToolDrawerOpen] = useState(false)
  const [deleting, setDeleting] = useState<AIMCPTool | null>(null)

  const toolsQuery = useQuery({
    queryKey: ['ai-config', 'tools-catalog'],
    queryFn: () => apiGet<MCPToolsCatalog>('/api/v1/ai/mcp/tools'),
  })
  const serversQuery = useQuery({
    queryKey: ['ai-config', 'mcp-servers'],
    queryFn: () => apiGet<AIMCPServer[]>('/api/v1/ai/mcp/servers'),
  })

  const invalidate = () =>
    void qc.invalidateQueries({ queryKey: ['ai-config', 'tools-catalog'] })

  const updateToolMut = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string
      payload: Partial<Pick<AIMCPTool, 'risk_level' | 'enabled'>>
    }) => apiPut<AIMCPTool>(`/api/v1/ai/mcp/tools/${id}`, payload),
    onSuccess: invalidate,
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const policyMut = useMutation({
    mutationFn: ({
      name,
      requireConfirm,
    }: {
      name: string
      requireConfirm: boolean
    }) =>
      apiPut<unknown>(
        `/api/v1/agent/tool-policies/${encodeURIComponent(name)}`,
        {
          require_confirm: requireConfirm,
        }
      ),
    onSuccess: () => {
      toast.success(t('common.saved'))
      invalidate()
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const createToolMut = useMutation({
    mutationFn: (payload: MCPToolCreatePayload) =>
      apiPost<AIMCPTool>('/api/v1/ai/mcp/tools', payload),
    onSuccess: () => {
      toast.success(t('common.created'))
      setToolDrawerOpen(false)
      invalidate()
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const deleteToolMut = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/api/v1/ai/mcp/tools/${id}`),
    onSuccess: () => {
      toast.success(t('common.deleted'))
      setDeleting(null)
      invalidate()
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const servers = serversQuery.data ?? []
  const kw = keyword.trim().toLowerCase()
  const mcpTools = (toolsQuery.data?.mcp_tools ?? []).filter(
    (tl) =>
      (serverFilter === '' ||
        (serverFilter !== '__builtin__' && tl.server_id === serverFilter)) &&
      (!kw ||
        tl.qualified_name.toLowerCase().includes(kw) ||
        tl.description.toLowerCase().includes(kw))
  )
  const builtinTools =
    serverFilter === '' || serverFilter === '__builtin__'
      ? (toolsQuery.data?.builtin_tools ?? []).filter(
          (b) =>
            !kw ||
            b.name.toLowerCase().includes(kw) ||
            b.title.toLowerCase().includes(kw) ||
            b.description.toLowerCase().includes(kw)
        )
      : []

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <div className='flex flex-wrap items-center gap-2'>
          <Select
            value={serverFilter || '__all__'}
            onValueChange={(v) => setServerFilter(v === '__all__' ? '' : v)}
          >
            <SelectTrigger size='sm' className='w-44'>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='__all__'>
                {t('aiConfig.allSources')}
              </SelectItem>
              <SelectItem value='__builtin__'>
                {t('aiConfig.builtinToolsGroup')}
              </SelectItem>
              {servers.map((s) => (
                <SelectItem key={s.id} value={s.id}>
                  {s.name} ({s.code})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Input
            className='h-8 w-56 text-xs'
            placeholder={t('common.search')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </div>
        {canWrite ? (
          <Button
            size='sm'
            variant='outline'
            disabled={servers.length === 0}
            onClick={() => setToolDrawerOpen(true)}
          >
            <Plus className='size-4' />
            {t('aiConfig.manualToolBtn')}
          </Button>
        ) : null}
      </div>

      <QueryState
        isLoading={toolsQuery.isLoading}
        isFetching={toolsQuery.isFetching}
        error={toolsQuery.isError ? toolsQuery.error : null}
        onRetry={() => void toolsQuery.refetch()}
        isEmpty={mcpTools.length === 0 && builtinTools.length === 0}
        emptyText={t('aiConfig.emptyTools')}
        emptyDescription={t('aiConfig.emptyToolsDesc')}
      >
        <div className='space-y-4'>
          {builtinTools.length > 0 ? (
            <section className='space-y-2'>
              <h3 className='flex items-center gap-1.5 text-sm font-medium'>
                <Wrench className='size-4 text-muted-foreground' />
                {t('aiConfig.builtinToolsGroup')}（{builtinTools.length}）
              </h3>
              <div className='overflow-hidden rounded-lg border border-border bg-card shadow-card'>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t('aiConfig.toolName')}</TableHead>
                      <TableHead>{t('aiConfig.description')}</TableHead>
                      <TableHead>{t('aiConfig.riskLevel')}</TableHead>
                      <TableHead>{t('aiConfig.confirmPolicy')}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {builtinTools.map((b) => (
                      <TableRow key={b.name}>
                        <TableCell>
                          <div className='font-medium'>{b.title || b.name}</div>
                          <div className='font-mono text-xs text-muted-foreground'>
                            {b.name}
                          </div>
                        </TableCell>
                        <TableCell className='max-w-sm text-xs text-muted-foreground'>
                          <span className='line-clamp-2'>{b.description}</span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              b.risk_level === 'confirm' ? 'warning' : 'info'
                            }
                          >
                            {b.risk_level === 'confirm'
                              ? t('aiConfig.riskConfirm')
                              : t('aiConfig.riskRead')}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {b.risk_level === 'confirm' ? (
                            <Switch
                              checked={b.require_confirm}
                              disabled={!canManageModel || policyMut.isPending}
                              aria-label={t('aiConfig.confirmPolicy')}
                              onCheckedChange={(checked) =>
                                policyMut.mutate({
                                  name: b.name,
                                  requireConfirm: checked,
                                })
                              }
                            />
                          ) : (
                            <span className='text-xs text-muted-foreground'>
                              {t('aiConfig.readAutoPass')}
                            </span>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </section>
          ) : null}

          {serverFilter !== '__builtin__' ? (
            <section className='space-y-2'>
              <h3 className='text-sm font-medium'>
                {t('aiConfig.mcpToolsGroup')}（{mcpTools.length}）
              </h3>
              {mcpTools.length === 0 ? (
                <div className='rounded-lg border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground'>
                  {t('aiConfig.emptyMcpTools')}
                </div>
              ) : (
                <div className='overflow-hidden rounded-lg border border-border bg-card shadow-card'>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>{t('aiConfig.qualifiedName')}</TableHead>
                        <TableHead>{t('aiConfig.description')}</TableHead>
                        <TableHead>{t('aiConfig.riskLevel')}</TableHead>
                        <TableHead>{t('aiConfig.enabled')}</TableHead>
                        <TableHead className='text-end'>
                          {t('common.actions')}
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {mcpTools.map((tl) => (
                        <TableRow key={tl.id}>
                          <TableCell className='font-mono text-xs'>
                            {tl.qualified_name}
                          </TableCell>
                          <TableCell className='max-w-sm text-xs text-muted-foreground'>
                            <span className='line-clamp-2'>
                              {tl.description || '—'}
                            </span>
                          </TableCell>
                          <TableCell>
                            <Select
                              value={tl.risk_level}
                              disabled={!canWrite || updateToolMut.isPending}
                              onValueChange={(v) =>
                                updateToolMut.mutate({
                                  id: tl.id,
                                  payload: { risk_level: v },
                                })
                              }
                            >
                              <SelectTrigger size='sm' className='w-32'>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value='read'>
                                  {t('aiConfig.riskRead')}
                                </SelectItem>
                                <SelectItem value='confirm'>
                                  {t('aiConfig.riskConfirm')}
                                </SelectItem>
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell>
                            <Switch
                              checked={tl.enabled}
                              disabled={!canWrite || updateToolMut.isPending}
                              aria-label={t('aiConfig.enabled')}
                              onCheckedChange={(checked) =>
                                updateToolMut.mutate({
                                  id: tl.id,
                                  payload: { enabled: checked },
                                })
                              }
                            />
                          </TableCell>
                          <TableCell>
                            <div className='flex justify-end'>
                              {canWrite ? (
                                <RowActions
                                  items={[
                                    {
                                      key: 'delete',
                                      label: t('common.delete'),
                                      icon: <Trash2 />,
                                      destructive: true,
                                      onSelect: () => setDeleting(tl),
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
              )}
            </section>
          ) : null}
        </div>
      </QueryState>

      {toolDrawerOpen ? (
        <MCPToolDrawer
          open={toolDrawerOpen}
          onOpenChange={setToolDrawerOpen}
          servers={servers}
          defaultServerId={
            serverFilter && serverFilter !== '__builtin__'
              ? serverFilter
              : undefined
          }
          saving={createToolMut.isPending}
          onSubmit={(payload) => createToolMut.mutate(payload)}
        />
      ) : null}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        destructive
        title={t('aiConfig.deleteToolTitle')}
        desc={t('aiConfig.deleteToolDesc', {
          name: deleting?.qualified_name ?? '',
        })}
        cancelBtnText={t('common.cancel')}
        confirmText={t('common.delete')}
        isLoading={deleteToolMut.isPending}
        handleConfirm={() => {
          if (deleting) deleteToolMut.mutate(deleting.id)
        }}
      />
    </div>
  )
}
