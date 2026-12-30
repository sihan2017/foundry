import { useState } from 'react'
import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Ban, Play, PlayCircle, RefreshCw, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiGet, apiPost } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format-date'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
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
import {
  DataTableShell,
  PageHeader,
  RowActions,
} from '@/components/workspace'
import { JobDetailDialog } from '@/features/jobs/job-detail-dialog'

export const Route = createFileRoute('/_authenticated/jobs')({
  component: JobsPage,
})

interface Task {
  task_name: string
  config_id: string
  name: string
  enabled: boolean
  runnable: boolean
}
interface Job {
  id: number
  kind: string
  state: string
  task_name: string
  name?: string
  config_id?: string
  attempt: number
  max_attempts: number
  created_at: string
}
interface JobsResponse {
  tasks: Task[]
  recent_jobs: Job[]
  total: number
  page_size: number
}

type JobAction =
  | { kind: 'trigger'; task: Task }
  | { kind: 'retry' | 'cancel'; jobID: number }
const canCancelStates = new Set([
  'available',
  'scheduled',
  'pending',
  'retryable',
  'running',
])
const jobStates = [
  'available',
  'scheduled',
  'pending',
  'running',
  'retryable',
  'completed',
  'cancelled',
  'discarded',
]

function JobsPage() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const { hasPermission: can } = useAuthStore((state) => state.auth)
  const [detailJobId, setDetailJobId] = useState<number | null>(null)
  const [target, setTarget] = useState<JobAction | null>(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('all')
  const [config, setConfig] = useState('all')
  const canManage = can('ui:jobs:manage')
  const canRetry = canManage && can('api:platform.jobs.retry')
  const canCancel = canManage && can('api:platform.jobs.cancel')
  const canTrigger = canManage && can('api:platform.jobs.trigger')
  const jobs = useQuery({
    queryKey: ['river-jobs', page, status, config],
    queryFn: () =>
      apiGet<JobsResponse>('/api/v1/jobs', {
        page,
        status: status === 'all' ? undefined : status,
        config_id: config === 'all' ? undefined : config,
      }),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  })
  const action = useMutation({
    mutationFn: (selection: JobAction) =>
      selection.kind === 'trigger'
        ? apiPost<{ job_id: number }>('/api/v1/jobs/trigger', {
            task_name: selection.task.task_name,
            config_id: selection.task.config_id,
          })
        : apiPost<{ job_id: number }>(
            `/api/v1/jobs/${selection.jobID}/${selection.kind}`
          ),
    onSuccess: (result, selection) => {
      toast.success(
        selection.kind === 'trigger'
          ? t('catalog.syncQueued', { id: result.job_id })
          : t(selection.kind === 'retry' ? 'jobs.retried' : 'jobs.cancelled')
      )
      setTarget(null)
      void qc.invalidateQueries({ queryKey: ['river-jobs'] })
      void qc.invalidateQueries({ queryKey: ['river-job', result.job_id] })
    },
    onError: (error) => toast.error(error.message),
  })
  const total = jobs.data?.total ?? 0
  const pageSize = jobs.data?.page_size ?? 20
  const hasFilters = status !== 'all' || config !== 'all'
  const resetFilters = () => {
    setStatus('all')
    setConfig('all')
    setPage(1)
  }
  const taskName = (task: { name?: string; task_name: string }) =>
    task.name ||
    (task.task_name === 'orgsync.run'
      ? t('nav.orgsync')
      : task.task_name || t('catalog.backgroundJob'))
  const tasks = jobs.data?.tasks ?? []
  const executions = jobs.data?.recent_jobs ?? []

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>
      <Main fixed className='gap-3 py-3 sm:py-3.5'>
        <PageHeader
          title={t('jobs.title')}
          description={t('jobs.subtitle')}
          actions={
            <Button
              variant='outline'
              size='sm'
              loading={jobs.isFetching}
              onClick={() => void jobs.refetch()}
            >
              {!jobs.isFetching ? <RefreshCw className='size-3.5' /> : null}
              {t('common.refresh')}
            </Button>
          }
        />
        <Card className='shrink-0'>
          <CardHeader className='pb-2'>
            <CardTitle className='text-sm font-semibold'>
              {t('catalog.jobDefinitions')}
            </CardTitle>
          </CardHeader>
          <CardContent className='max-h-44 overflow-y-auto overscroll-contain'>
            <QueryState
              isLoading={jobs.isLoading}
              error={jobs.error}
              isEmpty={!tasks.length}
              emptyText={t('common.noData')}
              onRetry={() => void jobs.refetch()}
              skeleton={
                <div className='space-y-1.5'>
                  <Skeleton className='h-8 w-full' />
                  <Skeleton className='h-8 w-full' />
                </div>
              }
            >
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('catalog.jobName')}</TableHead>
                    <TableHead>{t('catalog.jobCategory')}</TableHead>
                    <TableHead>{t('common.status')}</TableHead>
                    <TableHead className='text-end'>
                      {t('common.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {tasks.map((task) => (
                    <TableRow key={task.config_id}>
                      <TableCell className='font-medium'>{task.name}</TableCell>
                      <TableCell>{t('nav.orgsync')}</TableCell>
                      <TableCell>
                        <StatusBadge
                          status={task.enabled ? 'enabled' : 'disabled'}
                        />
                      </TableCell>
                      <TableCell className='text-end'>
                        {canTrigger && (
                          <Button
                            size='sm'
                            variant='outline'
                            className='h-7 text-xs'
                            disabled={!task.runnable}
                            onClick={() => setTarget({ kind: 'trigger', task })}
                          >
                            <Play className='size-3.5' />
                            {t('jobs.triggerTask')}
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </QueryState>
          </CardContent>
        </Card>

        <DataTableShell
          isLoading={jobs.isLoading}
          isFetching={jobs.isFetching}
          skeletonColumns={5}
          toolbar={
            <div className='flex w-full flex-wrap items-center justify-between gap-2'>
              <span className='text-sm font-semibold text-foreground'>
                {t('jobs.historyTitle')}
              </span>
              <div className='flex flex-wrap items-center gap-2'>
                <Select
                  value={config}
                  onValueChange={(value) => {
                    setConfig(value)
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    aria-label={t('catalog.jobName')}
                    className='h-8 min-w-36 text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='all'>{t('catalog.allJobs')}</SelectItem>
                    {tasks.map((task) => (
                      <SelectItem key={task.config_id} value={task.config_id}>
                        {task.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={status}
                  onValueChange={(value) => {
                    setStatus(value)
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    aria-label={t('common.status')}
                    className='h-8 min-w-32 text-xs'
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value='all'>
                      {t('catalog.allStatuses')}
                    </SelectItem>
                    {jobStates.map((state) => (
                      <SelectItem key={state} value={state}>
                        {t(`common.statusValues.${state}`)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {hasFilters ? (
                  <Button
                    type='button'
                    size='sm'
                    variant='ghost'
                    className='h-8 text-xs'
                    onClick={resetFilters}
                  >
                    <RotateCcw className='size-3.5' />
                    {t('common.reset')}
                  </Button>
                ) : null}
              </div>
            </div>
          }
          pagination={{
            page,
            pageSize,
            total,
            onPageChange: setPage,
          }}
        >
          <table className='w-full border-separate border-spacing-0 text-xs'>
            <thead>
              <tr className='text-left text-muted-foreground'>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('catalog.jobName')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('common.status')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('jobs.attempts')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('jobs.createdAt')}
                </th>
                <th className='px-3.5 py-2.5 text-right font-semibold'>
                  {t('common.actions')}
                </th>
              </tr>
            </thead>
            <tbody>
              {jobs.error ? (
                <tr>
                  <td colSpan={5} className='px-4 py-6'>
                    <QueryState
                      error={jobs.error}
                      isFetching={jobs.isFetching}
                      onRetry={() => void jobs.refetch()}
                    />
                  </td>
                </tr>
              ) : !executions.length ? (
                <tr>
                  <td colSpan={5} className='px-4 py-8'>
                    <QueryState
                      isEmpty
                      emptyText={t('jobs.emptyHistory')}
                      emptyAction={
                        hasFilters ? (
                          <Button
                            type='button'
                            size='sm'
                            variant='outline'
                            onClick={resetFilters}
                          >
                            <RotateCcw className='size-3.5' />
                            {t('common.reset')}
                          </Button>
                        ) : undefined
                      }
                    />
                  </td>
                </tr>
              ) : (
                executions.map((job) => (
                  <tr
                    key={job.id}
                    className='transition-colors hover:bg-muted/45'
                  >
                    <td className='border-b border-border px-3.5 py-2.5 font-medium'>
                      {taskName(job)}{' '}
                      <span className='ms-1 font-mono text-xs font-normal text-muted-foreground tabular-nums'>
                        #{job.id}
                      </span>
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5'>
                      <StatusBadge status={job.state} />
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 font-mono tabular-nums'>
                      {job.attempt}/{job.max_attempts}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 font-mono text-muted-foreground tabular-nums'>
                      {formatDateTime(job.created_at)}
                    </td>
                    <td className='border-b border-border px-3.5 py-2 text-right'>
                      <RowActions
                        items={[
                          {
                            key: 'detail',
                            label: t('jobs.viewDetail'),
                            emphasis: true,
                            hidden: !can('api:platform.jobs.detail'),
                            onSelect: () => setDetailJobId(job.id),
                          },
                          {
                            key: 'retry',
                            label: t('jobs.retry'),
                            icon: <PlayCircle className='size-3.5' />,
                            hidden: !(
                              canRetry &&
                              job.task_name === 'orgsync.run' &&
                              job.state !== 'running'
                            ),
                            onSelect: () =>
                              setTarget({ kind: 'retry', jobID: job.id }),
                          },
                          {
                            key: 'cancel',
                            label: t('jobs.cancel'),
                            icon: <Ban className='size-3.5' />,
                            destructive: true,
                            hidden: !(
                              canCancel &&
                              job.task_name === 'orgsync.run' &&
                              canCancelStates.has(job.state)
                            ),
                            onSelect: () =>
                              setTarget({ kind: 'cancel', jobID: job.id }),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </DataTableShell>
        {target && (
          <ConfirmDialog
            open
            onOpenChange={(open) => !open && setTarget(null)}
            title={t(
              target.kind === 'trigger'
                ? 'jobs.confirmTriggerTitle'
                : target.kind === 'retry'
                  ? 'jobs.confirmRetryTitle'
                  : 'jobs.confirmCancelTitle'
            )}
            desc={
              target.kind === 'trigger'
                ? t('jobs.confirmTriggerDesc', { task: target.task.name })
                : t(
                    target.kind === 'retry'
                      ? 'jobs.confirmRetryDesc'
                      : 'jobs.confirmCancelDesc',
                    { id: target.jobID }
                  )
            }
            confirmText={t(
              target.kind === 'trigger'
                ? 'jobs.triggerTask'
                : target.kind === 'retry'
                  ? 'jobs.retry'
                  : 'jobs.cancel'
            )}
            destructive={target.kind === 'cancel'}
            isLoading={action.isPending}
            handleConfirm={() => action.mutate(target)}
          />
        )}
        <JobDetailDialog
          jobId={detailJobId}
          onOpenChange={(open) => !open && setDetailJobId(null)}
          canRetry={canRetry}
          canCancel={canCancel}
          onRetry={(jobID) => setTarget({ kind: 'retry', jobID })}
          onCancel={(jobID) => setTarget({ kind: 'cancel', jobID })}
        />
      </Main>
    </>
  )
}
