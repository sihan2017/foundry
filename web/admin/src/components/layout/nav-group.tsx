import { type ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { ChevronRight, Folder } from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  useSidebar,
} from '@/components/ui/sidebar'
import { Badge } from '../ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '../ui/dropdown-menu'
import {
  type NavCollapsible,
  type NavItem,
  type NavLink,
  type NavGroup as NavGroupProps,
} from './types'
import { useActiveNavUrl } from './use-authorized-nav-groups'

const navSelectionStyles = cn(
  'relative data-[active=true]:bg-sidebar-active data-[active=true]:font-semibold data-[active=true]:text-sidebar-active-foreground',
  'data-[active=true]:before:absolute data-[active=true]:before:inset-y-1.5 data-[active=true]:before:inset-s-0 data-[active=true]:before:w-[3px] data-[active=true]:before:rounded-e-sm data-[active=true]:before:bg-sidebar-primary'
)
const navButtonStyles = cn('h-8.5 gap-2.5 px-2.5', navSelectionStyles)

export function NavGroup({ title, items }: NavGroupProps) {
  const { state, isMobile } = useSidebar()
  const href = useActiveNavUrl()
  const collapsed = state === 'collapsed' && !isMobile
  return (
    <SidebarGroup
      className={cn('px-2.5 py-1.5', collapsed && 'items-center px-0 py-0.5')}
    >
      {title && !collapsed && (
        <SidebarGroupLabel className='h-6 px-2.5 text-[11px] font-semibold tracking-wide text-sidebar-muted-foreground'>
          {title}
        </SidebarGroupLabel>
      )}
      <SidebarMenu className={cn('gap-0.5', collapsed && 'items-center')}>
        {items.map((item) => {
          const key = `${item.title}-${item.url}`

          if (!item.items)
            return <SidebarMenuLink key={key} item={item} href={href} />

          if (collapsed)
            return (
              <SidebarMenuCollapsedDropdown key={key} item={item} href={href} />
            )

          return <SidebarMenuCollapsible key={key} item={item} href={href} />
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}

function NavBadge({ children }: { children: ReactNode }) {
  return (
    <Badge
      variant='secondary'
      className='ms-auto rounded-full px-1.5 py-0 text-[11px] tabular-nums'
    >
      {children}
    </Badge>
  )
}

function NavLinkAnchor({
  item,
  onNavigate,
  className,
  children,
  onClick,
  ...rest
}: Omit<React.ComponentPropsWithoutRef<'a'>, 'href'> & {
  item: NavLink
  onNavigate?: () => void
}) {
  const handleClick: React.MouseEventHandler<HTMLAnchorElement> = (event) => {
    onClick?.(event)
    onNavigate?.()
  }
  if (item.external) {
    return (
      <a
        {...rest}
        href={String(item.url)}
        onClick={handleClick}
        className={className}
      >
        {children}
      </a>
    )
  }
  return (
    <Link
      {...rest}
      to={item.url}
      onClick={handleClick}
      className={className}
    >
      {children}
    </Link>
  )
}

function SidebarMenuLink({ item, href }: { item: NavLink; href: string }) {
  const { setOpenMobile, state, isMobile } = useSidebar()
  const collapsed = state === 'collapsed' && !isMobile
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        asChild
        isActive={checkIsActive(href, item)}
        tooltip={item.title}
        className={cn(
          navButtonStyles,
          collapsed && 'size-9 justify-center gap-0 px-0 [&>svg]:size-[18px]'
        )}
      >
        <NavLinkAnchor item={item} onNavigate={() => setOpenMobile(false)}>
          {item.icon && <item.icon />}
          {!collapsed && <span>{item.title}</span>}
          {!collapsed && item.badge && <NavBadge>{item.badge}</NavBadge>}
        </NavLinkAnchor>
      </SidebarMenuButton>
    </SidebarMenuItem>
  )
}

function SidebarMenuCollapsible({
  item,
  href,
}: {
  item: NavCollapsible
  href: string
}) {
  const { setOpenMobile } = useSidebar()
  return (
    <Collapsible
      asChild
      defaultOpen={checkIsActive(href, item)}
      className='group/collapsible'
    >
      <SidebarMenuItem>
        <CollapsibleTrigger asChild>
          <SidebarMenuButton tooltip={item.title} className={navButtonStyles}>
            {item.icon ? <item.icon /> : <Folder />}
            <span>{item.title}</span>
            {item.badge && <NavBadge>{item.badge}</NavBadge>}
            <ChevronRight className='ms-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90 rtl:rotate-180' />
          </SidebarMenuButton>
        </CollapsibleTrigger>
        <CollapsibleContent className='CollapsibleContent'>
          <SidebarMenuSub>
            {item.items.map((subItem) => (
              <SidebarMenuSubItem key={subItem.title}>
                <SidebarMenuSubButton
                  asChild
                  isActive={checkIsActive(href, subItem)}
                  className={cn('h-8', navSelectionStyles)}
                >
                  <NavLinkAnchor
                    item={subItem}
                    onNavigate={() => setOpenMobile(false)}
                  >
                    {subItem.icon && <subItem.icon />}
                    <span>{subItem.title}</span>
                    {subItem.badge && <NavBadge>{subItem.badge}</NavBadge>}
                  </NavLinkAnchor>
                </SidebarMenuSubButton>
              </SidebarMenuSubItem>
            ))}
          </SidebarMenuSub>
        </CollapsibleContent>
      </SidebarMenuItem>
    </Collapsible>
  )
}

function SidebarMenuCollapsedDropdown({
  item,
  href,
}: {
  item: NavCollapsible
  href: string
}) {
  return (
    <SidebarMenuItem>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <SidebarMenuButton
            tooltip={item.title}
            isActive={checkIsActive(href, item)}
            className={cn(
              navButtonStyles,
              'size-9 justify-center gap-0 px-0 [&>svg]:size-[18px]'
            )}
          >
            {item.icon ? <item.icon /> : <Folder />}
            <span className='sr-only'>{item.title}</span>
            {item.badge && <NavBadge>{item.badge}</NavBadge>}
          </SidebarMenuButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent side='right' align='start' sideOffset={4}>
          <DropdownMenuLabel>
            {item.title} {item.badge ? `(${item.badge})` : ''}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {item.items.map((sub) => (
            <DropdownMenuItem key={`${sub.title}-${sub.url}`} asChild>
              <NavLinkAnchor
                item={sub}
                className={checkIsActive(href, sub) ? 'bg-secondary' : ''}
              >
                {sub.icon && <sub.icon />}
                <span className='max-w-52 text-wrap'>{sub.title}</span>
                {sub.badge && (
                  <span className='ms-auto text-xs'>{sub.badge}</span>
                )}
              </NavLinkAnchor>
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </SidebarMenuItem>
  )
}

function checkIsActive(href: string, item: NavItem) {
  return (
    item.url === href ||
    item.items?.some((entry) => entry.url === href) === true
  )
}
