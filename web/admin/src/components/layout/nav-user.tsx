import { Link } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  BadgeCheck,
  ChevronsUpDown,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Palette,
  Sun,
  UserRound,
} from 'lucide-react'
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
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { SignOutDialog } from '@/components/sign-out-dialog'

type NavUserProps = {
  user: {
    name: string
    email: string
    avatar: string
  }
}

export function NavUser({ user }: NavUserProps) {
  const { isMobile } = useSidebar()
  const [open, setOpen] = useDialogState()
  const { t, locale, setLocale } = useI18n()
  const { theme, setTheme } = useTheme()
  const initials = user.name.slice(0, 2).toUpperCase()

  return (
    <>
      <SidebarMenu>
        <SidebarMenuItem>
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarMenuButton
                size='lg'
                className='h-11 rounded-md px-2 data-[state=open]:bg-sidebar-accent data-[state=open]:text-sidebar-accent-foreground'
              >
                <Avatar className='size-7 rounded-full border border-border'>
                  <AvatarImage src={user.avatar} alt={user.name} />
                  <AvatarFallback className='bg-primary/10 text-xs font-semibold text-primary'>
                    {initials}
                  </AvatarFallback>
                </Avatar>
                <div className='grid flex-1 text-start text-xs leading-tight'>
                  <span className='truncate font-semibold text-foreground'>
                    {user.name}
                  </span>
                  <span className='truncate text-[11px] text-muted-foreground'>
                    {user.email}
                  </span>
                </div>
                <ChevronsUpDown className='ms-auto size-3.5 text-muted-foreground' />
              </SidebarMenuButton>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              className='w-64 rounded-lg shadow-float'
              side={isMobile ? 'bottom' : 'right'}
              align='end'
              sideOffset={6}
            >
              <DropdownMenuLabel className='p-0 font-normal'>
                <div className='flex items-center gap-2.5 px-2 py-2 text-start text-sm'>
                  <Avatar className='size-8 rounded-full border border-border'>
                    <AvatarImage src={user.avatar} alt={user.name} />
                    <AvatarFallback className='bg-primary/10 text-xs font-semibold text-primary'>
                      {initials}
                    </AvatarFallback>
                  </Avatar>
                  <div className='grid flex-1 text-start leading-tight'>
                    <span className='truncate text-sm font-semibold'>
                      {user.name}
                    </span>
                    <span className='truncate text-xs text-muted-foreground'>
                      {user.email}
                    </span>
                  </div>
                </div>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />

              {/* Compact Theme & Language controls folded cleanly inside account menu */}
              <div className='space-y-1.5 px-2 py-1.5'>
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
                onClick={() => setOpen(true)}
              >
                <LogOut />
                {t('auth.signOutBtn')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </SidebarMenuItem>
      </SidebarMenu>

      <SignOutDialog open={!!open} onOpenChange={setOpen} />
    </>
  )
}
