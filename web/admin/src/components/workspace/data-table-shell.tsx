import type { ReactNode } from 'react'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'

export interface PaginationProps {
  page: number
  pageSize: number
  total: number
  pageSizeOptions?: number[]
  onPageChange: (page: number) => void
  onPageSizeChange?: (pageSize: number) => void
  summaryExtra?: ReactNode
}

interface DataTableShellProps {
  toolbar?: ReactNode
  banner?: ReactNode
  children: ReactNode
  pagination?: PaginationProps
  footer?: ReactNode
  isLoading?: boolean
  isFetching?: boolean
  skeletonRows?: number
  skeletonColumns?: number
  className?: string
  bodyClassName?: string
}

const SKELETON_COL_WIDTHS = ['w-28', 'w-40', 'w-24', 'w-32', 'w-16', 'w-20']

function DataTableSkeleton({
  rows,
  columns,
}: {
  rows: number
  columns: number
}) {
  return (
    <table className='w-full caption-bottom text-sm' aria-hidden='true'>
      <thead>
        <tr className='border-b border-border'>
          {Array.from({ length: columns }).map((_, colIdx) => (
            <th key={colIdx} className='h-10 px-3 text-start align-middle'>
              <Skeleton
                className={cn(
                  'h-3.5',
                  SKELETON_COL_WIDTHS[colIdx % SKELETON_COL_WIDTHS.length]
                )}
              />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }).map((_, rowIdx) => (
          <tr key={rowIdx} className='border-b border-border last:border-0'>
            {Array.from({ length: columns }).map((_, colIdx) => (
              <td key={colIdx} className='h-11 px-3 align-middle'>
                <Skeleton
                  className={cn(
                    'h-4',
                    SKELETON_COL_WIDTHS[
                      (colIdx + rowIdx) % SKELETON_COL_WIDTHS.length
                    ]
                  )}
                />
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function DataTableShell({
  toolbar,
  banner,
  children,
  pagination,
  footer,
  isLoading = false,
  isFetching = false,
  skeletonRows = 8,
  skeletonColumns = 5,
  className,
  bodyClassName,
}: DataTableShellProps) {
  const { t } = useI18n()
  const showRefetchBar = isFetching && !isLoading

  return (
    <section
      data-slot='data-table-shell'
      aria-busy={isLoading || isFetching || undefined}
      data-fetching={showRefetchBar ? 'true' : undefined}
      className={cn(
        'flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-border bg-card text-card-foreground shadow-card',
        className
      )}
    >
      {toolbar ? (
        <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border px-3.5 py-2.5'>
          {toolbar}
        </div>
      ) : null}

      {banner ? (
        <div className='shrink-0 border-b border-border px-3.5 py-2'>
          {banner}
        </div>
      ) : null}

      <div className='relative flex min-h-0 flex-1 flex-col'>
        {showRefetchBar ? (
          <div
            data-slot='data-table-fetching-bar'
            role='progressbar'
            aria-label={t('common.loading')}
            className='motion-indeterminate-track pointer-events-none absolute inset-x-0 top-0 z-20'
          >
            <div className='motion-indeterminate-bar' />
          </div>
        ) : null}

        <div
          className={cn(
            'min-h-0 flex-1 overflow-auto transition-opacity duration-150 [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:border-b [&_thead_th]:border-border [&_thead_th]:bg-muted/95 [&_thead_th]:backdrop-blur-xs',
            showRefetchBar && 'opacity-65',
            bodyClassName
          )}
        >
          {isLoading ? (
            <DataTableSkeleton rows={skeletonRows} columns={skeletonColumns} />
          ) : (
            children
          )}
        </div>
      </div>

      {pagination ? (
        <DataTablePagination {...pagination} />
      ) : footer ? (
        <div className='shrink-0 border-t border-border bg-card px-3.5 py-2'>
          {footer}
        </div>
      ) : null}
    </section>
  )
}

export function DataTablePagination({
  page,
  pageSize,
  total,
  pageSizeOptions = [10, 20, 50],
  onPageChange,
  onPageSizeChange,
  summaryExtra,
}: PaginationProps) {
  const { t } = useI18n()
  const totalPages = Math.max(1, Math.ceil(total / pageSize))

  return (
    <div className='flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-border bg-card px-3.5 py-2 text-xs text-muted-foreground'>
      <div className='flex flex-wrap items-center gap-2 tabular-nums'>
        <span>
          {t('common.pageInfo', {
            page,
            totalPages,
            total: total.toLocaleString(),
          })}
        </span>
        {summaryExtra}
      </div>
      <div className='flex items-center gap-2'>
        {onPageSizeChange ? (
          <>
            <span>{t('common.pageSize')}</span>
            <Select
              value={String(pageSize)}
              onValueChange={(v) => {
                onPageSizeChange(Number(v))
                onPageChange(1)
              }}
            >
              <SelectTrigger className='h-7 w-18 text-xs tabular-nums'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {pageSizeOptions.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {size}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        ) : null}
        <Button
          size='sm'
          variant='outline'
          className='h-7 px-2.5 text-xs'
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
        >
          {t('common.prevPage')}
        </Button>
        <Button
          size='sm'
          variant='outline'
          className='h-7 px-2.5 text-xs'
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
        >
          {t('common.nextPage')}
        </Button>
      </div>
    </div>
  )
}
