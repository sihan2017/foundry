import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Copy, RotateCcw, Search, X } from 'lucide-react'
import { toast } from 'sonner'
import { apiGet } from '@/lib/api-client'
import {
  dayEndExclusiveIso,
  dayStartIso,
  formatDateTime,
} from '@/lib/format-date'
import { useDebouncedValue } from '@/hooks/use-debounced-value'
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
import { DatePicker } from '@/components/date-picker'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { TopBarActions } from '@/components/top-bar-actions'
import {
  DataTableShell,
  DetailDrawer,
  PageHeader,
} from '@/components/workspace'

export const Route = createFileRoute('/_authenticated/audit')({
  component: AuditPage,
})

interface AuditItem {
  id: string
  principal_kind: string
  principal_id: string
  actor_id?: string
  action: string
  path: string
  method: string
  status_code: number
  ip: string
  request_id: string
  detail?: Record<string, unknown>
  created_at: string
}

function AuditPage() {
  const { t } = useI18n()
  const [page, setPage] = useState(1)
  const [keyword, setKeyword] = useState('')
  const [method, setMethod] = useState('')
  const [statusGroup, setStatusGroup] = useState('')
  const [startDate, setStartDate] = useState<Date | undefined>()
  const [endDate, setEndDate] = useState<Date | undefined>()
  const [detailItem, setDetailItem] = useState<AuditItem | null>(null)

  const debouncedKeyword = useDebouncedValue(keyword.trim(), 350)

  const startTime = startDate ? dayStartIso(startDate) : ''
  const endTime = endDate ? dayEndExclusiveIso(endDate) : ''
  const hasRange = Boolean(startDate || endDate)
  const hasFilters = Boolean(keyword.trim() || method || statusGroup || hasRange)
  const resetFilters = () => {
    setKeyword('')
    setMethod('')
    setStatusGroup('')
    setStartDate(undefined)
    setEndDate(undefined)
    setPage(1)
  }

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: [
      'audit-logs',
      page,
      debouncedKeyword,
      method,
      statusGroup,
      startTime,
      endTime,
    ],
    queryFn: () =>
      apiGet<{ items: AuditItem[]; total: number }>('/api/v1/audit-logs', {
        page,
        page_size: 20,
        ...(debouncedKeyword ? { keyword: debouncedKeyword } : {}),
        ...(method ? { method } : {}),
        ...(statusGroup ? { status_group: statusGroup } : {}),
        ...(startTime ? { start_time: startTime } : {}),
        ...(endTime ? { end_time: endTime } : {}),
      }),
    placeholderData: (prev) => prev,
  })

  const total = data?.total ?? 0

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main fixed className='gap-3 py-3 sm:py-3.5'>
        <PageHeader title={t('audit.title')} description={t('audit.subtitle')} />

        <DataTableShell
          isLoading={isLoading}
          isFetching={isFetching}
          skeletonColumns={6}
          toolbar={
            <div className='flex w-full flex-wrap items-center gap-2'>
              <div className='relative min-w-[200px] flex-1'>
                <Search className='absolute top-2 left-2.5 size-3.5 text-muted-foreground' />
                <Input
                  controlSize='sm'
                  placeholder={t('common.search')}
                  className='pl-8'
                  value={keyword}
                  onChange={(e) => {
                    setKeyword(e.target.value)
                    setPage(1)
                  }}
                />
              </div>
              <Select
                value={method || '__all__'}
                onValueChange={(v) => {
                  setMethod(v === '__all__' ? '' : v)
                  setPage(1)
                }}
              >
                <SelectTrigger
                  size='sm'
                  className='w-32'
                  aria-label={t('audit.methodFilter')}
                >
                  <SelectValue placeholder={t('audit.methodFilter')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='__all__'>
                    {t('audit.methodFilter')}: {t('common.all')}
                  </SelectItem>
                  <SelectItem value='POST'>POST</SelectItem>
                  <SelectItem value='PUT'>PUT</SelectItem>
                  <SelectItem value='DELETE'>DELETE</SelectItem>
                </SelectContent>
              </Select>
              <Select
                value={statusGroup || '__all__'}
                onValueChange={(v) => {
                  setStatusGroup(v === '__all__' ? '' : v)
                  setPage(1)
                }}
              >
                <SelectTrigger
                  size='sm'
                  className='w-32'
                  aria-label={t('audit.statusFilter')}
                >
                  <SelectValue placeholder={t('audit.statusFilter')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value='__all__'>
                    {t('audit.statusFilter')}: {t('common.all')}
                  </SelectItem>
                  <SelectItem value='2xx'>2xx</SelectItem>
                  <SelectItem value='4xx'>4xx</SelectItem>
                  <SelectItem value='5xx'>5xx</SelectItem>
                </SelectContent>
              </Select>
              <div className='flex items-center gap-1.5'>
                <DatePicker
                  selected={startDate}
                  onSelect={(date) => {
                    setStartDate(date)
                    if (date && endDate && date > endDate) setEndDate(date)
                    setPage(1)
                  }}
                  placeholder={t('audit.startDate')}
                  className='h-8 w-[140px] text-xs'
                />
                <span className='text-xs text-muted-foreground'>~</span>
                <DatePicker
                  selected={endDate}
                  onSelect={(date) => {
                    setEndDate(date)
                    if (date && startDate && date < startDate)
                      setStartDate(date)
                    setPage(1)
                  }}
                  placeholder={t('audit.endDate')}
                  className='h-8 w-[140px] text-xs'
                />
              </div>
              {hasRange && (
                <Button
                  variant='ghost'
                  size='sm'
                  className='h-8 px-2'
                  aria-label={t('audit.clearRange')}
                  title={t('audit.clearRange')}
                  onClick={() => {
                    setStartDate(undefined)
                    setEndDate(undefined)
                    setPage(1)
                  }}
                >
                  <X className='size-3.5' />
                </Button>
              )}
              {hasFilters && (
                <Button
                  type='button'
                  variant='ghost'
                  size='sm'
                  className='h-8 text-xs'
                  onClick={resetFilters}
                >
                  <RotateCcw className='size-3.5' />
                  {t('common.reset')}
                </Button>
              )}
            </div>
          }
          pagination={{
            page,
            pageSize: 20,
            total,
            onPageChange: setPage,
          }}
        >
          <table className='w-full border-separate border-spacing-0 text-xs'>
            <thead>
              <tr className='text-left text-muted-foreground'>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('audit.colTime')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('audit.colAction')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('audit.colPrincipal')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('audit.colActor')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('audit.colIp')}
                </th>
                <th className='px-3.5 py-2.5 font-semibold'>
                  {t('audit.colStatus')}
                </th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr>
                  <td colSpan={6} className='px-4 py-6'>
                    <QueryState
                      error={error}
                      isFetching={isFetching}
                      onRetry={() => void refetch()}
                    />
                  </td>
                </tr>
              ) : (data?.items || []).length === 0 ? (
                <tr>
                  <td colSpan={6} className='px-4 py-8'>
                    <QueryState
                      isEmpty
                      emptyText={t('audit.empty')}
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
                (data?.items || []).map((it) => (
                  <tr
                    key={it.id}
                    tabIndex={0}
                    role='button'
                    className='cursor-pointer transition-colors hover:bg-muted/45 focus-visible:bg-muted/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden focus-visible:ring-inset'
                    onClick={() => setDetailItem(it)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault()
                        setDetailItem(it)
                      }
                    }}
                  >
                    <td className='border-b border-border px-3.5 py-2.5 font-mono text-muted-foreground tabular-nums'>
                      {formatDateTime(it.created_at)}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 font-mono font-medium text-foreground'>
                      {it.action || it.path}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 font-mono'>
                      {it.principal_kind}:{it.principal_id || '-'}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 font-mono'>
                      {it.actor_id || '-'}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5 font-mono tabular-nums'>
                      {it.ip || '-'}
                    </td>
                    <td className='border-b border-border px-3.5 py-2.5'>
                      <Badge
                        variant={
                          it.status_code < 400 ? 'success' : 'destructive'
                        }
                        className='tabular-nums'
                      >
                        {it.status_code}
                      </Badge>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </DataTableShell>
      </Main>

      <DetailDrawer
        open={!!detailItem}
        onOpenChange={(o) => !o && setDetailItem(null)}
        title={t('audit.detailTitle')}
        description={detailItem ? `${detailItem.method} ${detailItem.path}` : ''}
      >
        {detailItem && (
          <div className='space-y-3'>
            <div className='flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-xs'>
              <span className='truncate font-mono text-muted-foreground'>
                {t('common.requestId')}: {detailItem.request_id}
              </span>
              <Button
                size='sm'
                variant='ghost'
                className='h-6 px-1.5'
                aria-label={t('common.copy')}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(detailItem.request_id)
                    toast.success(t('common.copied'))
                  } catch {
                    toast.error(t('common.copyFailed'))
                  }
                }}
              >
                <Copy className='size-3' />
              </Button>
            </div>
            <div className='space-y-1.5'>
              <div className='flex justify-end'>
                <Button
                  type='button'
                  size='sm'
                  variant='ghost'
                  className='h-6 px-2 text-xs'
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(
                        JSON.stringify(detailItem, null, 2)
                      )
                      toast.success(t('common.copied'))
                    } catch {
                      toast.error(t('common.copyFailed'))
                    }
                  }}
                >
                  <Copy className='size-3' />
                  {t('common.copy')}
                </Button>
              </div>
              <pre className='overflow-auto rounded-md border border-border bg-muted/40 p-3 font-mono text-xs'>
                {JSON.stringify(detailItem, null, 2)}
              </pre>
            </div>
          </div>
        )}
      </DetailDrawer>
    </>
  )
}
