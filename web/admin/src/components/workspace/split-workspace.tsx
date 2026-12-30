import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface SplitWorkspaceProps {
  aside?: ReactNode
  children: ReactNode
  className?: string
  asideClassName?: string
}

export function SplitWorkspace({
  aside,
  children,
  className,
  asideClassName,
}: SplitWorkspaceProps) {
  return (
    <div
      data-slot='split-workspace'
      className={cn(
        'grid min-h-0 flex-1 gap-3',
        aside &&
          'lg:grid-cols-[14rem_minmax(0,1fr)] xl:grid-cols-[15.5rem_minmax(0,1fr)]',
        className
      )}
    >
      {aside ? (
        <aside
          className={cn(
            'flex min-h-0 w-full min-w-0 flex-col overflow-hidden rounded-lg border border-border bg-card shadow-card',
            asideClassName
          )}
        >
          {aside}
        </aside>
      ) : null}
      <div className='flex min-h-0 min-w-0 flex-col'>{children}</div>
    </div>
  )
}
