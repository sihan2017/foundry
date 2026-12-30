import type { ReactNode } from 'react'
import { useI18n } from '@/i18n'
import { Ellipsis } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export interface RowActionItem {
  key: string
  label: string
  icon?: ReactNode
  onSelect: () => void
  hidden?: boolean
  disabled?: boolean
  /** Highlight primary inline action text */
  emphasis?: boolean
  /** Destructive actions are always grouped into the overflow menu unless explicitly marked inline */
  destructive?: boolean
  /** Force action into the More menu even when inline slots remain */
  overflow?: boolean
}

interface RowActionsProps {
  items: RowActionItem[]
  /** Maximum number of pinned inline actions before folding into More dropdown (default 2) */
  maxInline?: number
  className?: string
}

export function RowActions({
  items,
  maxInline = 2,
  className,
}: RowActionsProps) {
  const { t } = useI18n()
  const visible = items.filter((item) => !item.hidden)
  if (!visible.length) return null

  const inline: RowActionItem[] = []
  const overflow: RowActionItem[] = []

  for (const item of visible) {
    if (!item.overflow && !item.destructive && inline.length < maxInline) {
      inline.push(item)
    } else {
      overflow.push(item)
    }
  }

  const normalOverflow = overflow.filter((i) => !i.destructive)
  const destructiveOverflow = overflow.filter((i) => i.destructive)

  return (
    <div
      className={cn('inline-flex items-center justify-end gap-0.5', className)}
    >
      {inline.map((item) => (
        <Button
          key={item.key}
          type='button'
          size='sm'
          variant='ghost'
          disabled={item.disabled}
          onClick={item.onSelect}
          className={cn(
            'h-7 px-2 text-xs font-medium',
            item.emphasis
              ? 'text-primary hover:text-primary'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {item.label}
        </Button>
      ))}

      {overflow.length > 0 ? (
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              type='button'
              size='icon'
              variant='ghost'
              className='size-7 text-muted-foreground hover:text-foreground'
              aria-label={t('catalog.moreActions')}
            >
              <Ellipsis className='size-4' aria-hidden='true' />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align='end' className='min-w-36'>
            {normalOverflow.map((item) => (
              <DropdownMenuItem
                key={item.key}
                disabled={item.disabled}
                onSelect={item.onSelect}
              >
                {item.icon}
                {item.label}
              </DropdownMenuItem>
            ))}
            {normalOverflow.length > 0 && destructiveOverflow.length > 0 ? (
              <DropdownMenuSeparator />
            ) : null}
            {destructiveOverflow.map((item) => (
              <DropdownMenuItem
                key={item.key}
                disabled={item.disabled}
                variant='destructive'
                onSelect={item.onSelect}
              >
                {item.icon}
                {item.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </div>
  )
}
