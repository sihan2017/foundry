import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Copy, Edit, Link2, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { getAppConfig } from '@/lib/config'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Can } from '@/components/can'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { TopBarActions } from '@/components/top-bar-actions'
import { PageHeader } from '@/components/workspace/page-header'
import { OAuthClientsCard } from '@/features/oauth-clients'
import { SsoConnectorDrawer } from '@/features/sso/sso-connector-drawer'
import {
  buildConnectorPayload,
  connectorToForm,
  EMPTY_CONNECTOR_FORM,
  type Connector,
  type ConnectorFormState,
  type DirectoryOption,
} from '@/features/sso/sso-types'

export const Route = createFileRoute('/_authenticated/sso')({
  component: SSOPage,
})

function SSOPage() {
  const { t } = useI18n()
  const { hasPermission: can, endpointFields } = useAuthStore(
    (state) => state.auth
  )
  const canWriteConnectors = can('ui:sso:manage')
  const canListDirectories = can('api:iam.sso.directories')
  const canSeeOAuth = can('ui:sso:oauth') && can('api:iam.client.list')
  const qc = useQueryClient()
  const [form, setForm] = useState<ConnectorFormState>(EMPTY_CONNECTOR_FORM)
  const [connectorOpen, setConnectorOpen] = useState(false)
  const submitEndpoint = form.id ? 'api:iam.sso.update' : 'api:iam.sso.create'
  const canWriteSecret =
    !!endpointFields[submitEndpoint]?.['iam.sso.client_secret']?.writable
  const canSubmit = canWriteConnectors && can(submitEndpoint)
  const [deleteTarget, setDeleteTarget] = useState<Connector | null>(null)

  function closeConnector() {
    setConnectorOpen(false)
    setForm(EMPTY_CONNECTOR_FORM)
  }

  const {
    data: connectors = [],
    isLoading: connectorsLoading,
    error: connectorsError,
    refetch: refetchConnectors,
  } = useQuery({
    queryKey: ['sso-connectors'],
    queryFn: () => apiGet<Connector[]>('/api/v1/sso/connectors'),
  })

  const directories = useQuery({
    queryKey: ['sso-directories'],
    enabled: canListDirectories,
    queryFn: () => apiGet<DirectoryOption[]>('/api/v1/sso/directories'),
  })
  const directoriesByID = new Map(
    (directories.data ?? []).map((directory) => [directory.id, directory])
  )

  const saveMut = useMutation({
    mutationFn: () => {
      const payload = buildConnectorPayload(form, canWriteSecret)
      return form.id
        ? apiPut(`/api/v1/sso/connectors/${form.id}`, payload)
        : apiPost('/api/v1/sso/connectors', payload)
    },
    onSuccess: () => {
      toast.success(t('common.save'))
      closeConnector()
      void qc.invalidateQueries({ queryKey: ['sso-connectors'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const delMut = useMutation({
    mutationFn: (id: string) => apiDelete(`/api/v1/sso/connectors/${id}`),
    onSuccess: () => {
      toast.success(t('common.delete'))
      setDeleteTarget(null)
      void qc.invalidateQueries({ queryKey: ['sso-connectors'] })
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const issuerBase = getAppConfig().oidcIssuer

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main className='space-y-4'>
        <PageHeader title={t('sso.title')} description={t('sso.subtitle')} />

        <Card>
          <CardHeader className='flex flex-wrap items-center justify-between gap-2'>
            <CardTitle className='flex items-center gap-2 text-base'>
              <Link2 className='h-4 w-4' /> {t('sso.connectorsTitle')}
            </CardTitle>
            {canWriteConnectors && can('api:iam.sso.create') && (
              <Button
                size='sm'
                onClick={() => {
                  setForm(EMPTY_CONNECTOR_FORM)
                  setConnectorOpen(true)
                }}
              >
                <Plus /> {t('sso.addConnector')}
              </Button>
            )}
          </CardHeader>
          <CardContent className='space-y-4'>
            <QueryState
              isLoading={connectorsLoading}
              error={connectorsError}
              isEmpty={connectors.length === 0}
              emptyText={t('sso.emptyConnectors')}
              emptyAction={
                canWriteConnectors && can('api:iam.sso.create') ? (
                  <Button
                    type='button'
                    size='sm'
                    onClick={() => {
                      setForm(EMPTY_CONNECTOR_FORM)
                      setConnectorOpen(true)
                    }}
                  >
                    <Plus className='size-3.5' /> {t('sso.addConnector')}
                  </Button>
                ) : undefined
              }
              onRetry={() => void refetchConnectors()}
            >
              {connectors.map((c) => {
                const callbackUrl = `${issuerBase}/api/v1/auth/sso/${c.code}/callback`
                return (
                  <div
                    key={c.id}
                    className='flex items-center justify-between gap-2 rounded border border-border p-3 text-sm'
                  >
                    <div className='min-w-0 flex-1'>
                      <div className='flex flex-wrap items-center gap-2 font-medium'>
                        <span className='truncate'>{c.name}</span>
                        {!c.enabled && (
                          <Badge variant='outline'>
                            {t('common.disabled')}
                          </Badge>
                        )}
                      </div>
                      <div className='mt-1 flex flex-wrap items-center gap-2 text-xs text-muted-foreground'>
                        <span>
                          {t('catalog.ssoDirectory')}
                          {' · '}
                          {c.sync_config_id
                            ? (directoriesByID.get(c.sync_config_id)?.name ??
                              (directories.isSuccess
                                ? t('catalog.deletedConfig')
                                : c.sync_config_id))
                            : t('catalog.directoryNone')}
                        </span>
                        <Badge
                          variant={c.auto_create_user ? 'secondary' : 'outline'}
                        >
                          {t(
                            c.auto_create_user
                              ? 'catalog.ssoRegistrationOn'
                              : 'catalog.ssoSyncedOnly'
                          )}
                        </Badge>
                      </div>
                      <div className='mt-1 flex items-center gap-1 font-mono text-xs text-muted-foreground'>
                        <span className='truncate'>
                          {t('oauthClients.redirects')} · {callbackUrl}
                        </span>
                        <Button
                          type='button'
                          size='icon'
                          variant='ghost'
                          className='size-6 shrink-0'
                          aria-label={t('common.copy')}
                          title={t('common.copy')}
                          onClick={async () => {
                            try {
                              await navigator.clipboard.writeText(callbackUrl)
                              toast.success(t('common.copied'))
                            } catch {
                              toast.error(t('common.copyFailed'))
                            }
                          }}
                        >
                          <Copy className='size-3' />
                        </Button>
                      </div>
                    </div>
                    <Can perm='ui:sso:manage'>
                      <div className='flex shrink-0 gap-1'>
                        {can('api:iam.sso.update') && (
                          <Button
                            size='icon'
                            variant='ghost'
                            className='size-8'
                            aria-label={t('common.edit')}
                            onClick={() => {
                              setForm(connectorToForm(c))
                              setConnectorOpen(true)
                            }}
                          >
                            <Edit className='h-4 w-4' />
                          </Button>
                        )}
                        {can('api:iam.sso.delete') && (
                          <Button
                            size='icon'
                            variant='ghost'
                            className='size-8'
                            aria-label={t('common.delete')}
                            onClick={() => setDeleteTarget(c)}
                          >
                            <Trash2 className='h-4 w-4 text-destructive' />
                          </Button>
                        )}
                      </div>
                    </Can>
                  </div>
                )
              })}
            </QueryState>
          </CardContent>
        </Card>

        {canSeeOAuth && (
          <>
            <OAuthClientsCard />
            <details className='space-y-2 rounded-md border p-3'>
              <summary className='cursor-pointer rounded text-sm font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'>
                {t('sso.oidcEndpointsTitle')}
              </summary>
              <div className='grid gap-2 sm:grid-cols-2'>
                {[
                  [
                    t('sso.discovery'),
                    `${issuerBase}/.well-known/openid-configuration`,
                  ],
                  [t('sso.publicKeys'), `${issuerBase}/.well-known/jwks.json`],
                ].map(([lbl, url]) => (
                  <div
                    key={lbl}
                    className='flex items-center justify-between gap-2 rounded border bg-muted/30 px-3 py-2 text-xs'
                  >
                    <span className='min-w-0 truncate font-mono'>
                      {lbl}: {url}
                    </span>
                    <Button
                      type='button'
                      size='icon'
                      variant='ghost'
                      className='size-6 shrink-0'
                      aria-label={t('common.copy')}
                      title={t('common.copy')}
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(url)
                          toast.success(t('common.copied'))
                        } catch {
                          toast.error(t('common.copyFailed'))
                        }
                      }}
                    >
                      <Copy className='h-3 w-3' />
                    </Button>
                  </div>
                ))}
              </div>
            </details>
          </>
        )}

        <Can perm='ui:sso:manage'>
          <SsoConnectorDrawer
            open={connectorOpen}
            onClose={closeConnector}
            form={form}
            onChange={setForm}
            canSubmit={canSubmit}
            canWriteSecret={canWriteSecret}
            canListDirectories={canListDirectories}
            directories={directories.data ?? []}
            directoriesError={directories.error}
            isPending={saveMut.isPending}
            onSubmit={() => saveMut.mutate()}
          />
        </Can>

        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title={t('sso.confirmDeleteTitle')}
          desc={t('sso.confirmDeleteDesc', {
            name: deleteTarget
              ? `${deleteTarget.name} (${deleteTarget.code})`
              : '',
          })}
          confirmText={t('common.delete')}
          destructive
          isLoading={delMut.isPending}
          handleConfirm={() => deleteTarget && delMut.mutate(deleteTarget.id)}
        />
      </Main>
    </>
  )
}
