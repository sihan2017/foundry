import { useEffect, useState } from 'react'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { SidebarTrigger } from '@/components/ui/sidebar'
import { NavigationBreadcrumb } from './navigation-breadcrumb'

type HeaderProps = React.HTMLAttributes<HTMLElement> & {
  fixed?: boolean
  ref?: React.Ref<HTMLElement>
}

export function Header({ className, fixed, children, ...props }: HeaderProps) {
  const [offset, setOffset] = useState(0)
  const { t } = useI18n()

  useEffect(() => {
    const onScroll = () => {
      setOffset(document.body.scrollTop || document.documentElement.scrollTop)
    }
    document.addEventListener('scroll', onScroll, { passive: true })
    return () => document.removeEventListener('scroll', onScroll)
  }, [])

  return (
    <header
      className={cn(
        'z-40 h-13 shrink-0 border-b border-border bg-card/90 backdrop-blur-sm',
        fixed && 'header-fixed peer/header sticky top-0 w-full',
        offset > 10 && fixed ? 'shadow-xs' : 'shadow-none',
        className
      )}
      {...props}
    >
      <div className='relative flex h-full min-w-0 items-center gap-2 px-3 sm:gap-3 sm:px-5'>
        <SidebarTrigger
          variant='ghost'
          className='size-8 text-muted-foreground hover:text-foreground'
          aria-label={t('nav.toggleConsoleNav')}
          title={t('nav.toggleConsoleNav')}
        />
        <NavigationBreadcrumb />
        {children}
      </div>
    </header>
  )
}
