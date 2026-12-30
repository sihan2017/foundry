import { useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { Ban, Copy, PlayCircle, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'
import { apiGet } from '@/lib/api-client'
import { formatDateTime, formatRelativeTime } from '@/lib/format-date'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { DetailDrawer } from '@/components/workspace/detail-drawer'

interface JobAttemptError {
  at: string
  attempt: number
  error: string
  trace?: string
}

interface JobDetail {
  id: number
  kind: string
  state: string
  queue: string
  attempt: number
  max_attempts: number
  priority: number
  task_name: string
  name?: string
  args: unknown
  errors: JobAttemptError[]
  metadata?: unknown
  tags: string[]
  created_at: string
  scheduled_at: string
  attempted_at?: string | null
  finalized_at?: string | null
  attempted_by: string[]
  can_retry: boolean
  can_cancel: boolean
}

interface JobDetailDialogProps {
  jobId: number | null
  onOpenChange: (open: boolean) => void
  canRetry: boolean
  canCancel: boolean
  onRetry: (id: number) => void
  onCancel: (id: number) => void
}

export function JobDetailDialog({
  jobId,
  onOpenChange,
  canRetry,
  canCancel,
  onRetry,
  onCancel,
}: JobDetailDialogProps) {
  const { t } = useI18n()
  const open = jobId !== null
  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['river-job', jobId],
    queryFn: () => apiGet<JobDetail>(`/api/v1/jobs/${jobId}`),
    enabled: open,
    refetchInterval: (query) =>
      query.state.data?.state === 'running' ? 3_000 : false,
  })

  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      className='sm:max-w-xl'
      title={
        <span className='flex items-center gap-2'>
          {data?.name || t('jobs.detailTitle')}
          {data && (
            <span className='font-mono text-sm text-muted-foreground tabular-nums'>
              #{data.id}
            </span>
          )}
        </span>
      }
      description={t('jobs.detailDesc')}
      footer={
        <>
          <Button
            variant='ghost'
            size='icon'
            className='me-auto'
            aria-label={t('common.refresh')}
            title={t('common.refresh')}
            loading={isFetching}
            onClick={() => void refetch()}
          >
            {!isFetching ? <RefreshCw className='size-4' /> : null}
          </Button>
          {data && (
            <>
              {canRetry && (
                <Button
                  variant='outline'
                  size='sm'
                  disabled={!data.can_retry}
                  onClick={() => onRetry(data.id)}
                >
                  <PlayCircle className='size-3.5' /> {t('jobs.retry')}
                </Button>
              )}
              {canCancel && (
                <Button
                  variant='outline'
                  size='sm'
                  disabled={!data.can_cancel}
                  onClick={() => onCancel(data.id)}
                >
                  <Ban className='size-3.5 text-destructive' />{' '}
                  {t('jobs.cancel')}
                </Button>
              )}
            </>
          )}
          <Button
            variant='outline'
            size='sm'
            onClick={() => onOpenChange(false)}
          >
            {t('common.close')}
          </Button>
        </>
      }
    >
      <QueryState
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        onRetry={() => void refetch()}
        skeleton={
          <div className='space-y-4'>
            <div className='flex gap-2'>
              <Skeleton className='h-5 w-16' />
              <Skeleton className='h-5 w-24' />
            </div>
            <div className='grid gap-2 sm:grid-cols-2'>
              <Skeleton className='h-7 w-full' />
              <Skeleton className='h-7 w-full' />
              <Skeleton className='h-7 w-full' />
              <Skeleton className='h-7 w-full' />
            </div>
            <Skeleton className='h-28 w-full' />
          </div>
        }
      >
        {data && (
          <div className='space-y-4 text-xs'>
            <div className='flex flex-wrap items-center gap-2'>
              <StatusBadge status={data.state} />
              <Badge variant='secondary' className='font-mono'>
                {data.kind}
              </Badge>
              {data.task_name && (
                <Badge variant='outline' className='font-mono'>
                  {data.task_name}
                </Badge>
              )}
              <span className='text-muted-foreground tabular-nums'>
                {t('jobs.queue')}: {data.queue} · {t('jobs.priority')}:{' '}
                {data.priority} · {t('jobs.attempts')}: {data.attempt}/
                {data.max_attempts}
              </span>
            </div>

            <dl className='grid gap-1 sm:grid-cols-2'>
              <Field
                label={t('jobs.createdAt')}
                value={fmt(data.created_at)}
                mono
              />
              <Field
                label={t('jobs.scheduledAt')}
                value={fmt(data.scheduled_at)}
                mono
              />
              <Field
                label={t('jobs.attemptedAt')}
                value={fmt(data.attempted_at)}
                mono
              />
              <Field
                label={t('jobs.finalizedAt')}
                value={fmtWithRelative(data.finalized_at)}
                mono
              />
              <Field
                label={t('jobs.attemptedBy')}
                value={data.attempted_by?.join(', ') || '-'}
                mono
              />
              <Field
                label={t('jobs.tags')}
                value={(data.tags || []).join(', ') || '-'}
              />
            </dl>

            <Section
              title={t('jobs.args')}
              action={
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  className='h-6 px-2 text-xs'
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(pretty(data.args))
                      toast.success(t('common.copied'))
                    } catch {
                      toast.error(t('common.copyFailed'))
                    }
                  }}
                >
                  <Copy className='size-3' />
                  {t('common.copy')}
                </Button>
              }
            >
              <pre className='max-h-44 overflow-auto rounded-md border border-border bg-muted/40 p-2.5 font-mono text-[11px] leading-relaxed'>
                {pretty(data.args)}
              </pre>
            </Section>

            <Section title={t('jobs.errorsTitle')}>
              {data.errors.length === 0 ? (
                <p className='text-muted-foreground'>{t('jobs.noErrors')}</p>
              ) : (
                <div className='space-y-2'>
                  {data.errors.map((e) => (
                    <div
                      key={`${e.attempt}-${e.at}`}
                      className='rounded-md border border-destructive/35 bg-destructive/5 p-2.5'
                    >
                      <div className='flex items-center justify-between text-[11px] text-muted-foreground tabular-nums'>
                        <span>
                          {t('jobs.attempts')} #{e.attempt} · {fmt(e.at)}
                        </span>
                      </div>
                      <p className='mt-1 font-mono text-[11px] text-destructive'>
                        {e.error}
                      </p>
                      {e.trace && (
                        <details className='mt-1'>
                          <summary className='cursor-pointer rounded text-[11px] text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'>
                            {t('jobs.stackTrace')}
                          </summary>
                          <pre className='mt-1 max-h-48 overflow-auto rounded bg-muted/60 p-2 font-mono text-[10px] leading-relaxed whitespace-pre-wrap'>
                            {e.trace}
                          </pre>
                        </details>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </div>
        )}
      </QueryState>
    </DetailDrawer>
  )
}

function Field({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className='flex justify-between gap-2 border-b border-dashed border-border py-1.5'>
      <dt className='text-muted-foreground'>{label}</dt>
      <dd className={mono ? 'truncate font-mono tabular-nums' : 'truncate'}>
        {value}
      </dd>
    </div>
  )
}

function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: React.ReactNode
  children: React.ReactNode
}) {
  return (
    <div className='space-y-1.5'>
      <div className='flex items-center justify-between gap-2'>
        <h4 className='font-semibold text-foreground'>{title}</h4>
        {action}
      </div>
      {children}
    </div>
  )
}

function fmt(value?: string | null): string {
  return formatDateTime(value)
}

function fmtWithRelative(value?: string | null): string {
  if (!value) return '-'
  return `${formatDateTime(value)} · ${formatRelativeTime(value)}`
}

function pretty(value: unknown): string {
  if (value === null || value === undefined) return '-'
  try {
    return JSON.stringify(value, null, 2)
  } catch {
    return String(value)
  }
}
