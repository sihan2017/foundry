import { Outlet } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Palette, ShieldCheck, UserCog } from 'lucide-react'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { TopBarActions } from '@/components/top-bar-actions'
import { PageHeader } from '@/components/workspace/page-header'
import { SidebarNav } from './components/sidebar-nav'

export function Settings() {
  const { t } = useI18n()

  const sidebarNavItems = [
    {
      title: t('settings.navProfile'),
      href: '/settings',
      icon: <UserCog size={16} />,
    },
    {
      title: t('settings.navAccount'),
      href: '/settings/account',
      icon: <ShieldCheck size={16} />,
    },
    {
      title: t('settings.navAppearance'),
      href: '/settings/appearance',
      icon: <Palette size={16} />,
    },
  ]

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>

      <Main fixed className='space-y-4'>
        <PageHeader
          title={t('settings.title')}
          description={t('settings.subtitle')}
        />
        <div className='flex min-h-0 flex-1 flex-col gap-4 overflow-hidden lg:flex-row'>
          <aside className='rounded-lg border border-border bg-card p-2.5 shadow-card lg:w-56 lg:shrink-0 lg:self-start'>
            <SidebarNav items={sidebarNavItems} />
          </aside>
          <div className='flex min-h-0 min-w-0 flex-1 overflow-hidden rounded-lg border border-border bg-card p-5 shadow-card'>
            <Outlet />
          </div>
        </div>
      </Main>
    </>
  )
}
