import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'

interface DetailDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: ReactNode
  description?: ReactNode
  children: ReactNode
  footer?: ReactNode
  className?: string
}

export function DetailDrawer({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  className,
}: DetailDrawerProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        className={cn('flex flex-col gap-0 p-0 sm:max-w-lg', className)}
      >
        <SheetHeader className='shrink-0 border-b border-border px-5 py-4'>
          <SheetTitle className='text-base font-semibold tracking-tight'>
            {title}
          </SheetTitle>
          {description ? (
            <SheetDescription className='text-xs'>
              {description}
            </SheetDescription>
          ) : null}
        </SheetHeader>
        <div
          data-slot='detail-drawer-body'
          className='min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4'
        >
          {children}
        </div>
        {footer ? (
          <SheetFooter className='shrink-0 flex-row justify-end gap-2 border-t border-border bg-card px-5 py-3'>
            {footer}
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
