import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  badge?: ReactNode
  actions?: ReactNode
  className?: string
}

export function PageHeader({
  title,
  description,
  badge,
  actions,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 flex-wrap items-end justify-between gap-3',
        className
      )}
    >
      <div className='min-w-0 space-y-0.5'>
        <div className='flex flex-wrap items-center gap-2'>
          <h1 className='truncate text-xl font-semibold tracking-tight text-foreground'>
            {title}
          </h1>
          {badge}
        </div>
        {description ? (
          <p className='text-xs text-muted-foreground sm:text-[13px]'>
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className='flex shrink-0 flex-wrap items-center gap-2'>
          {actions}
        </div>
      ) : null}
    </div>
  )
}
