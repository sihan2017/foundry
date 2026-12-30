import { useEffect, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  BadgeCheck,
  ChevronsUpDown,
  Languages,
  LayoutGrid,
  LogOut,
  Monitor,
  Moon,
  Palette,
  SlidersHorizontal,
  Sun,
  UserRound,
} from 'lucide-react'
import { LogoMark } from '@/assets/logo'
import { useAuthStore } from '@/stores/auth-store'
import { cn } from '@/lib/utils'
import { useTheme } from '@/context/theme-provider'
import useDialogState from '@/hooks/use-dialog-state'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import {
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  useSidebar,
} from '@/components/ui/sidebar'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { SignOutDialog } from '@/components/sign-out-dialog'
import { NavGroup } from './nav-group'
import { NavUser } from './nav-user'
import { useDomainNavigation } from './use-authorized-nav-groups'

const DOMAIN_SIDEBAR_STORAGE_PREFIX = 'foundry_sidebar_open_'

function readDomainSidebarOpen(domain: 'workspace' | 'platform'): boolean {
  try {
    const raw = window.localStorage.getItem(
      DOMAIN_SIDEBAR_STORAGE_PREFIX + domain
    )
    if (raw === 'true') return true
    if (raw === 'false') return false
  } catch {
    // ignore storage errors
  }
  return domain === 'platform'
}

function writeDomainSidebarOpen(
  domain: 'workspace' | 'platform',
  open: boolean
) {
  try {
    window.localStorage.setItem(
      DOMAIN_SIDEBAR_STORAGE_PREFIX + domain,
      String(open)
    )
  } catch {
    // ignore storage errors
  }
}

/**
 * Unified Collapsible Sidebar (236px expanded ↔ 56px icon rail collapsed).
 * Integrates Foundry brand header, domain switcher (Workspace ↔ Platform),
 * active domain navigation, and bottom account/preferences menu in a single bar.
 * Remembers expanded/collapsed state independently per domain.
 */
export function AppSidebar() {
  const { isMobile, open, setOpen, openMobile, setOpenMobile } = useSidebar()
  const { t, locale, setLocale } = useI18n()
  const { theme, setTheme } = useTheme()
  const navigate = useNavigate()
  const [signOutOpen, setSignOutOpen] = useDialogState()
  const { user, roles } = useAuthStore((s) => s.auth)
  const {
    activeDomain,
    activeGroups,
    allGroups,
    hasBothDomains,
    workspaceEntryUrl,
    platformEntryUrl,
  } = useDomainNavigation()
  const [syncedDomain, setSyncedDomain] = useState<string | null>(null)

  // Restore saved state whenever the user switches between Workspace and Platform.
  useEffect(() => {
    if (isMobile) return
    if (syncedDomain !== activeDomain) {
      const targetOpen = readDomainSidebarOpen(activeDomain)
      setOpen(targetOpen)
      queueMicrotask(() => setSyncedDomain(activeDomain))
    }
  }, [activeDomain, isMobile, setOpen, syncedDomain])

  // Persist user toggles under the active domain only after initial domain sync.
  useEffect(() => {
    if (isMobile || syncedDomain !== activeDomain) return
    writeDomainSidebarOpen(activeDomain, open)
  }, [activeDomain, isMobile, open, syncedDomain])

  const displayName = user?.display_name || user?.username || t('nav.settings')
  const subtitle = user?.email || roles.join(', ')
  const avatarSrc =
    user?.avatar_url ||
    `/api/v1/avatar/${user?.code || user?.username || 'ADMIN'}`
  const initials = displayName.slice(0, 1).toUpperCase()

  const navUser = {
    name: displayName,
    email: subtitle,
    avatar: avatarSrc,
  }

  const switchToDomain = (domain: 'workspace' | 'platform') => {
    if (domain === 'platform' && platformEntryUrl) {
      void navigate({ to: platformEntryUrl })
    } else {
      void navigate({ to: workspaceEntryUrl })
    }
  }

  if (isMobile) {
    return (
      <Sheet open={openMobile} onOpenChange={setOpenMobile}>
        <SheetContent
          data-sidebar='sidebar'
          data-slot='sidebar'
          data-mobile='true'
          className='w-[17rem] bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden'
          side='left'
        >
          <SheetHeader className='sr-only'>
            <SheetTitle>{t('nav.sidebar')}</SheetTitle>
            <SheetDescription>{t('nav.navigation')}</SheetDescription>
          </SheetHeader>
          <div className='flex h-full w-full flex-col'>
            <SidebarHeader className='h-13 shrink-0 justify-center border-b border-sidebar-border px-3.5 py-0'>
              <div className='flex items-center gap-2.5'>
                <LogoMark className='size-7' />
                <span className='truncate text-sm font-semibold tracking-tight text-foreground'>
                  {t('common.appName')}
                </span>
              </div>
            </SidebarHeader>
            <SidebarContent
              role='navigation'
              aria-label={t('nav.sidebar')}
              className='gap-0 overscroll-contain pt-1.5 pb-2'
            >
              {allGroups.map((props) => (
                <NavGroup key={props.id || props.title} {...props} />
              ))}
            </SidebarContent>
            <SidebarFooter className='border-t border-sidebar-border p-2'>
              <NavUser user={navUser} />
            </SidebarFooter>
          </div>
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <>
      <aside
        data-slot='sidebar'
        data-state={open ? 'expanded' : 'collapsed'}
        data-collapsible={open ? '' : 'icon'}
        aria-label={t('nav.navigation')}
        className={cn(
          'group sticky top-0 z-30 hidden h-svh shrink-0 flex-col overflow-hidden border-e border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-[var(--duration-panel)] ease-[var(--ease-drawer)] motion-reduce:transition-none md:flex',
          open ? 'w-[236px]' : 'w-14'
        )}
      >
        <div className='flex h-full w-full flex-col'>
          {/* Brand Header (aligned with h-13 top bar) */}
          <SidebarHeader
            className={cn(
              'h-13 shrink-0 justify-center border-b border-sidebar-border py-0',
              open ? 'px-3' : 'items-center px-0'
            )}
          >
            {open ? (
              <button
                type='button'
                onClick={() => void navigate({ to: workspaceEntryUrl })}
                className='flex w-full items-center gap-2.5 rounded-lg px-1 py-1 text-start transition-colors hover:bg-sidebar-accent/70 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
              >
                <LogoMark className='size-8' />
                <div className='grid min-w-0 flex-1 leading-tight'>
                  <span className='truncate text-sm font-semibold tracking-tight text-foreground'>
                    {t('common.appName')}
                  </span>
                  <span className='truncate text-[11px] text-muted-foreground'>
                    {t('common.appSubTitle')}
                  </span>
                </div>
              </button>
            ) : (
              <Tooltip>
                <TooltipTrigger asChild>
                  <button
                    type='button'
                    onClick={() => void navigate({ to: workspaceEntryUrl })}
                    aria-label={t('common.appName')}
                    className='flex size-9 items-center justify-center rounded-lg transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                  >
                    <LogoMark className='size-9 rounded-lg' />
                  </button>
                </TooltipTrigger>
                <TooltipContent side='right'>
                  {t('common.appName')} · {t('common.appSubTitle')}
                </TooltipContent>
              </Tooltip>
            )}
          </SidebarHeader>

          {/* Domain Switcher (Workspace ↔ Platform) */}
          {hasBothDomains && (
            <div
              className={cn(
                'shrink-0 border-b border-sidebar-border/70',
                open ? 'px-2.5 py-2' : 'flex justify-center py-2'
              )}
            >
              {open ? (
                <div
                  role='tablist'
                  aria-label={t('nav.navigation')}
                  className='grid grid-cols-2 gap-0.5 rounded-lg bg-muted/75 p-0.5'
                >
                  <button
                    type='button'
                    role='tab'
                    aria-selected={activeDomain === 'workspace'}
                    onClick={() => switchToDomain('workspace')}
                    className={cn(
                      'flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                      activeDomain === 'workspace'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <LayoutGrid className='size-3.5 shrink-0' aria-hidden='true' />
                    <span className='truncate'>{t('nav.domainWorkspace')}</span>
                  </button>
                  <button
                    type='button'
                    role='tab'
                    aria-selected={activeDomain === 'platform'}
                    onClick={() => switchToDomain('platform')}
                    className={cn(
                      'flex h-7 items-center justify-center gap-1.5 rounded-md px-2 text-xs font-medium transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                      activeDomain === 'platform'
                        ? 'bg-card text-foreground shadow-xs'
                        : 'text-muted-foreground hover:text-foreground'
                    )}
                  >
                    <SlidersHorizontal
                      className='size-3.5 shrink-0'
                      aria-hidden='true'
                    />
                    <span className='truncate'>{t('nav.domainPlatform')}</span>
                  </button>
                </div>
              ) : (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type='button'
                      onClick={() =>
                        switchToDomain(
                          activeDomain === 'workspace'
                            ? 'platform'
                            : 'workspace'
                        )
                      }
                      aria-label={
                        activeDomain === 'workspace'
                          ? t('nav.switchToPlatform')
                          : t('nav.switchToWorkspace')
                      }
                      className='flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary transition-colors hover:bg-primary/15 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                    >
                      {activeDomain === 'workspace' ? (
                        <SlidersHorizontal
                          className='size-[18px]'
                          aria-hidden='true'
                        />
                      ) : (
                        <LayoutGrid
                          className='size-[18px]'
                          aria-hidden='true'
                        />
                      )}
                    </button>
                  </TooltipTrigger>
                  <TooltipContent side='right'>
                    {activeDomain === 'workspace'
                      ? t('nav.switchToPlatform')
                      : t('nav.switchToWorkspace')}
                  </TooltipContent>
                </Tooltip>
              )}
            </div>
          )}

          {/* Active Domain Navigation */}
          <SidebarContent
            role='navigation'
            aria-label={t('nav.sidebar')}
            className={cn('gap-0 pt-1.5 pb-2', !open && 'items-center')}
          >
            {activeGroups.map((props, idx) => (
              <div
                key={props.id || props.title || idx}
                className={cn(
                  'w-full',
                  !open && idx > 0 && 'mt-1.5 flex flex-col items-center before:mb-1.5 before:block before:h-px before:w-6 before:bg-sidebar-border/80'
                )}
              >
                <NavGroup {...props} />
              </div>
            ))}
          </SidebarContent>

          {/* Bottom Account & Preferences */}
          <SidebarFooter
            className={cn(
              'shrink-0 border-t border-sidebar-border',
              open ? 'p-2' : 'flex items-center justify-center py-2.5'
            )}
          >
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                {open ? (
                  <button
                    type='button'
                    aria-label={t('auth.accountMenu', { name: displayName })}
                    className='flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-start transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                  >
                    <Avatar className='size-8 shrink-0 border border-border'>
                      <AvatarImage src={avatarSrc} alt={displayName} />
                      <AvatarFallback className='bg-primary/10 text-xs font-semibold text-primary'>
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className='grid min-w-0 flex-1 leading-tight'>
                      <span className='truncate text-xs font-semibold text-foreground'>
                        {displayName}
                      </span>
                      <span className='truncate text-[11px] text-muted-foreground'>
                        {subtitle}
                      </span>
                    </div>
                    <ChevronsUpDown
                      className='size-3.5 shrink-0 text-muted-foreground'
                      aria-hidden='true'
                    />
                  </button>
                ) : (
                  <button
                    type='button'
                    aria-label={t('auth.accountMenu', { name: displayName })}
                    className='rounded-full ring-offset-background transition-shadow duration-150 hover:ring-2 hover:ring-primary/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                  >
                    <Avatar className='size-8 border border-border'>
                      <AvatarImage src={avatarSrc} alt={displayName} />
                      <AvatarFallback className='bg-primary/10 text-xs font-semibold text-primary'>
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                  </button>
                )}
              </DropdownMenuTrigger>
              <DropdownMenuContent
                className='w-64 rounded-lg shadow-float'
                side='right'
                align='end'
                sideOffset={10}
              >
                <DropdownMenuLabel className='p-0 font-normal'>
                  <div className='flex items-center gap-2.5 px-2.5 py-2'>
                    <Avatar className='size-8 border border-border'>
                      <AvatarImage src={avatarSrc} alt={displayName} />
                      <AvatarFallback className='bg-primary/10 text-xs font-semibold text-primary'>
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className='grid min-w-0 flex-1 leading-tight'>
                      <span className='truncate text-sm font-semibold'>
                        {displayName}
                      </span>
                      <span className='truncate text-xs text-muted-foreground'>
                        {subtitle}
                      </span>
                    </div>
                  </div>
                </DropdownMenuLabel>
                <DropdownMenuSeparator />

                <div className='space-y-1.5 px-2.5 py-1.5'>
                  <div className='flex items-center justify-between gap-2 text-xs'>
                    <span className='text-muted-foreground'>
                      {t('auth.appearance')}
                    </span>
                    <div className='inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5'>
                      {(
                        [
                          { id: 'light', icon: Sun, label: t('theme.light') },
                          { id: 'dark', icon: Moon, label: t('theme.dark') },
                          {
                            id: 'system',
                            icon: Monitor,
                            label: t('theme.system'),
                          },
                        ] as const
                      ).map(({ id, icon: Icon, label }) => (
                        <button
                          key={id}
                          type='button'
                          title={label}
                          aria-label={label}
                          aria-pressed={theme === id}
                          onClick={() => setTheme(id)}
                          className={cn(
                            'flex size-6 items-center justify-center rounded-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                            theme === id
                              ? 'bg-card text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <Icon className='size-3.5' aria-hidden='true' />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className='flex items-center justify-between gap-2 text-xs'>
                    <span className='inline-flex items-center gap-1 text-muted-foreground'>
                      <Languages className='size-3.5' aria-hidden='true' />
                      {t('lang.toggle')}
                    </span>
                    <div className='inline-flex items-center rounded-md border border-border bg-muted/60 p-0.5'>
                      {(
                        [
                          { id: 'zh-CN', label: '中文' },
                          { id: 'en-US', label: 'EN' },
                        ] as const
                      ).map(({ id, label }) => (
                        <button
                          key={id}
                          type='button'
                          aria-pressed={locale === id}
                          onClick={() => setLocale(id)}
                          className={cn(
                            'h-6 rounded-sm px-2 text-[11px] font-medium transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                            locale === id
                              ? 'bg-card text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <DropdownMenuSeparator />
                <DropdownMenuGroup>
                  <DropdownMenuItem asChild>
                    <Link to='/settings'>
                      <UserRound />
                      {t('auth.profile')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to='/settings/account'>
                      <BadgeCheck />
                      {t('auth.account')}
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <Link to='/settings/appearance'>
                      <Palette />
                      {t('auth.appearance')}
                    </Link>
                  </DropdownMenuItem>
                </DropdownMenuGroup>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant='destructive'
                  onClick={() => setSignOutOpen(true)}
                >
                  <LogOut />
                  {t('auth.signOutBtn')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </SidebarFooter>
        </div>
      </aside>

      <SignOutDialog open={!!signOutOpen} onOpenChange={setSignOutOpen} />
    </>
  )
}
