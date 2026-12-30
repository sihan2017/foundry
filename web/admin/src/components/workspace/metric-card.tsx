import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import { Card } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'

interface MetricCardProps {
  label: ReactNode
  value: ReactNode
  description?: ReactNode
  statusNote?: ReactNode
  icon?: ReactNode
  badge?: ReactNode
  loading?: boolean
  className?: string
}

export function MetricCard({
  label,
  value,
  description,
  statusNote,
  icon,
  badge,
  loading = false,
  className,
}: MetricCardProps) {
  return (
    <Card
      aria-busy={loading || undefined}
      className={cn('gap-2 px-4 py-3.5', className)}
    >
      <div className='flex items-center justify-between gap-2 text-xs font-medium text-muted-foreground'>
        <span className='min-w-0 truncate'>{label}</span>
        {loading ? <Skeleton className='h-4 w-10 shrink-0' /> : (badge ?? icon)}
      </div>
      {loading ? (
        <Skeleton className='h-7 w-24' />
      ) : (
        <div className='text-2xl leading-tight font-semibold tracking-tight text-foreground tabular-nums'>
          {value}
        </div>
      )}
      {loading ? (
        description || statusNote ? (
          <Skeleton className='h-4 w-3/4' />
        ) : null
      ) : (
        <>
          {description ? (
            <p className='truncate text-xs text-muted-foreground'>
              {description}
            </p>
          ) : null}
          {statusNote ? (
            <div
              data-slot='metric-status-note'
              className='truncate text-[11px] text-muted-foreground/90'
            >
              {statusNote}
            </div>
          ) : null}
        </>
      )}
    </Card>
  )
}
