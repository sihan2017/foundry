import { useI18n } from '@/i18n'
import { ChevronRight } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { type NavGroup } from './types'
import {
  useActiveNavUrl,
  useDomainNavigation,
} from './use-authorized-nav-groups'

function getMenuPath(groups: NavGroup[], url: string) {
  for (const { title, items } of groups) {
    for (const item of items) {
      if (item.url === url) return [title, item.title].filter(Boolean)
      const child = item.items?.find((entry) => entry.url === url)
      if (child) return [title, item.title, child.title].filter(Boolean)
    }
  }
  return []
}

export function NavigationBreadcrumb() {
  const { t } = useI18n()
  const url = useActiveNavUrl()
  const { allGroups, activeDomain, hasBothDomains } = useDomainNavigation()
  const path = getMenuPath(allGroups, url)
  const currentTitle = path[path.length - 1]
  if (!currentTitle) return null

  return (
    <nav aria-label={t('nav.breadcrumb')} className='min-w-0'>
      <ol className='flex min-w-0 items-center gap-1.5 text-sm'>
        {hasBothDomains && (
          <li className='hidden shrink-0 items-center gap-1.5 @md/content:flex'>
            <Badge
              variant='secondary'
              className='rounded-sm bg-primary/10 px-1.5 py-0.5 text-[11px] font-semibold text-primary'
            >
              {activeDomain === 'workspace'
                ? t('nav.domainWorkspace')
                : t('nav.domainPlatform')}
            </Badge>
            <ChevronRight
              aria-hidden='true'
              className='size-3.5 shrink-0 text-muted-foreground rtl:rotate-180'
            />
          </li>
        )}
        {path.slice(0, -1).map((title, index) => (
          <li
            key={`${index}-${title}`}
            className='hidden min-w-0 items-center gap-1.5 text-muted-foreground @xl/content:flex'
          >
            <span className='max-w-36 truncate' title={title}>
              {title}
            </span>
            <ChevronRight
              aria-hidden='true'
              className='size-3.5 shrink-0 rtl:rotate-180'
            />
          </li>
        ))}
        <li
          aria-current='page'
          className='min-w-0 truncate font-semibold text-foreground'
          title={currentTitle}
        >
          {currentTitle}
        </li>
      </ol>
    </nav>
  )
}
