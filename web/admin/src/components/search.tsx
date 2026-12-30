import { useI18n } from '@/i18n'
import { SearchIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSearch } from '@/context/search-provider'
import { Button } from './ui/button'

export function Search({
  className = '',
  placeholder,
  ...props
}: React.ComponentProps<'button'> & { placeholder?: string }) {
  const { setOpen } = useSearch()
  const { t } = useI18n()
  return (
    <Button
      {...props}
      variant='outline'
      className={cn(
        'group relative size-8 flex-none justify-center rounded-md border-transparent bg-transparent text-sm font-normal text-muted-foreground shadow-none hover:bg-accent has-[>svg]:px-0',
        '@xl/content:h-8 @xl/content:w-56 @xl/content:justify-start @xl/content:border-border @xl/content:bg-muted/55 @xl/content:hover:border-border-strong @xl/content:has-[>svg]:px-2.5',
        className
      )}
      aria-label={placeholder ?? t('common.search')}
      aria-keyshortcuts='Meta+K Control+K'
      onClick={() => setOpen(true)}
    >
      <SearchIcon aria-hidden='true' className='size-3.5 shrink-0' />
      <span className='hidden truncate text-xs @xl/content:inline'>
        {placeholder ?? t('common.search')}
      </span>
      <kbd
        aria-hidden='true'
        className='pointer-events-none ms-auto hidden h-5 items-center gap-0.5 rounded border border-border bg-card px-1.5 font-mono text-[10px] font-medium text-muted-foreground select-none @xl/content:flex'
      >
        <span className='text-[11px]'>⌘</span>K
      </kbd>
    </Button>
  )
}
