import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { Pencil, Plus, RefreshCw, Server, Trash2 } from 'lucide-react'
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
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { RowActions } from '@/components/workspace'
import { errorMessage, type AIMCPServer } from './ai-config-types'
import { MCPServerDrawer, type MCPServerFormPayload } from './mcp-server-drawer'

export function MCPServersPanel() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const canWrite = useAuthStore((s) => s.auth.hasPermission('agent:mcp:write'))

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<AIMCPServer | null>(null)
  const [deleting, setDeleting] = useState<AIMCPServer | null>(null)

  const serversQuery = useQuery({
    queryKey: ['ai-config', 'mcp-servers'],
    queryFn: () => apiGet<AIMCPServer[]>('/api/v1/ai/mcp/servers'),
  })

  const invalidateAll = () => {
    void qc.invalidateQueries({ queryKey: ['ai-config', 'mcp-servers'] })
    void qc.invalidateQueries({ queryKey: ['ai-config', 'tools-catalog'] })
  }

  const saveMut = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id?: string
      payload: MCPServerFormPayload
    }) =>
      id
        ? apiPut<AIMCPServer>(`/api/v1/ai/mcp/servers/${id}`, payload)
        : apiPost<AIMCPServer>('/api/v1/ai/mcp/servers', payload),
    onSuccess: () => {
      toast.success(t('common.saved'))
      invalidateAll()
      setDrawerOpen(false)
      setEditing(null)
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const syncMut = useMutation({
    mutationFn: (id: string) =>
      apiPost<{ synced: number }>(`/api/v1/ai/mcp/servers/${id}/sync`),
    onSuccess: (res) => {
      toast.success(t('aiConfig.syncSuccess', { count: res.synced }))
      invalidateAll()
    },
    onError: (err) => {
      toast.error(errorMessage(err, t('aiConfig.syncFailed')))
      invalidateAll()
    },
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/api/v1/ai/mcp/servers/${id}`),
    onSuccess: () => {
      toast.success(t('common.deleted'))
      setDeleting(null)
      invalidateAll()
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  return (
    <div className='space-y-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <p className='text-xs text-muted-foreground'>
          {t('aiConfig.serversSummary', {
            count: serversQuery.data?.length ?? 0,
          })}
        </p>
        {canWrite ? (
          <Button
            size='sm'
            onClick={() => {
              setEditing(null)
              setDrawerOpen(true)
            }}
          >
            <Plus className='size-4' />
            {t('aiConfig.createServer')}
          </Button>
        ) : null}
      </div>

      <QueryState
        isLoading={serversQuery.isLoading}
        isFetching={serversQuery.isFetching}
        error={serversQuery.isError ? serversQuery.error : null}
        onRetry={() => void serversQuery.refetch()}
        isEmpty={(serversQuery.data ?? []).length === 0}
        emptyText={t('aiConfig.emptyServers')}
        emptyDescription={t('aiConfig.emptyServersDesc')}
      >
        <div className='overflow-hidden rounded-lg border border-border bg-card shadow-card'>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t('aiConfig.name')}</TableHead>
                <TableHead>{t('aiConfig.endpointUrl')}</TableHead>
                <TableHead>{t('aiConfig.authType')}</TableHead>
                <TableHead>{t('aiConfig.syncStatus')}</TableHead>
                <TableHead>{t('aiConfig.enabled')}</TableHead>
                <TableHead className='text-end'>
                  {t('common.actions')}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {(serversQuery.data ?? []).map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <div className='flex items-center gap-2 font-medium'>
                      <Server className='size-4 text-muted-foreground' />
                      <span>{s.name}</span>
                    </div>
                    <span className='font-mono text-xs text-muted-foreground'>
                      {s.code}
                    </span>
                  </TableCell>
                  <TableCell
                    className='max-w-xs truncate font-mono text-xs'
                    title={s.endpoint_url}
                  >
                    {s.endpoint_url}
                  </TableCell>
                  <TableCell>
                    <Badge variant='outline' className='font-mono'>
                      {s.auth_type}
                    </Badge>
                    {s.auth_header ? (
                      <p className='mt-0.5 font-mono text-[11px] text-muted-foreground'>
                        {s.auth_header}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell className='max-w-xs'>
                    {s.last_sync_status === 'ok' ? (
                      <StatusBadge
                        status='success'
                        label={t('aiConfig.syncOk')}
                      />
                    ) : s.last_sync_status === 'error' ? (
                      <StatusBadge
                        status='failed'
                        label={t('aiConfig.syncFailed')}
                      />
                    ) : (
                      <Badge variant='secondary'>
                        {t('aiConfig.neverSynced')}
                      </Badge>
                    )}
                    {s.last_sync_error ? (
                      <p
                        className='mt-0.5 line-clamp-2 text-xs text-destructive'
                        title={s.last_sync_error}
                      >
                        {s.last_sync_error}
                      </p>
                    ) : null}
                    {s.last_sync_at ? (
                      <p className='mt-0.5 text-[11px] text-muted-foreground'>
                        {formatDateTime(s.last_sync_at)}
                      </p>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <StatusBadge
                      status={s.enabled ? 'enabled' : 'disabled'}
                      label={
                        s.enabled
                          ? t('aiConfig.enabledShort')
                          : t('aiConfig.disabledShort')
                      }
                    />
                  </TableCell>
                  <TableCell>
                    <div className='flex justify-end'>
                      {canWrite ? (
                        <RowActions
                          maxInline={2}
                          items={[
                            {
                              key: 'sync',
                              label: t('aiConfig.syncTools'),
                              icon: <RefreshCw />,
                              emphasis: true,
                              disabled:
                                syncMut.isPending && syncMut.variables === s.id,
                              onSelect: () => syncMut.mutate(s.id),
                            },
                            {
                              key: 'edit',
                              label: t('common.edit'),
                              icon: <Pencil />,
                              onSelect: () => {
                                setEditing(s)
                                setDrawerOpen(true)
                              },
                            },
                            {
                              key: 'delete',
                              label: t('common.delete'),
                              icon: <Trash2 />,
                              destructive: true,
                              onSelect: () => setDeleting(s),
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

      {drawerOpen ? (
        <MCPServerDrawer
          open={drawerOpen}
          onOpenChange={(open) => {
            setDrawerOpen(open)
            if (!open) setEditing(null)
          }}
          server={editing}
          saving={saveMut.isPending}
          onSubmit={(payload) => saveMut.mutate({ id: editing?.id, payload })}
        />
      ) : null}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        destructive
        title={t('aiConfig.deleteServerTitle')}
        desc={t('aiConfig.deleteServerDesc', { name: deleting?.name ?? '' })}
        cancelBtnText={t('common.cancel')}
        confirmText={t('common.delete')}
        isLoading={deleteMut.isPending}
        handleConfirm={() => {
          if (deleting) deleteMut.mutate(deleting.id)
        }}
      />
    </div>
  )
}
