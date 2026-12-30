import { type LinkProps } from '@tanstack/react-router'

type BaseNavItem = {
  title: string
  titleKey?: string
  badge?: string
  icon?: React.ElementType
  perm?: string
  external?: boolean
}

type NavLink = BaseNavItem & {
  url: LinkProps['to'] | (string & {})
  items?: never
}

type NavCollapsible = BaseNavItem & {
  items: (BaseNavItem & { url: LinkProps['to'] | (string & {}) })[]
  url?: never
}

type NavItem = NavCollapsible | NavLink

type NavGroup = {
  id?: string
  title: string
  titleKey?: string
  items: NavItem[]
}

export type { NavGroup, NavItem, NavCollapsible, NavLink }
