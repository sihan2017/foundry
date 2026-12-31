import {
  BookOpen,
  Bot,
  Boxes,
  Clock,
  FlaskConical,
  Key,
  KeyRound,
  LayoutDashboard,
  Link2,
  Network,
  PlugZap,
  RefreshCw,
  ScrollText,
  Settings,
  Sparkles,
  Table2,
  Users,
  type LucideIcon,
} from 'lucide-react'

export type AppDomain = 'workspace' | 'platform'

// Stable route identifiers map only to built-in routes. The server controls
// which entries appear, with what labels and in which order and group.
export interface NavigationRoute {
  url: string
  titleKey: string
  icon: LucideIcon
  domain: AppDomain
  external?: boolean
}

export const navigationRoutes = new Map<string, NavigationRoute>([
  [
    'dashboard',
    {
      url: '/',
      titleKey: 'nav.dashboard',
      icon: LayoutDashboard,
      domain: 'workspace',
    },
  ],
  [
    'dyn_data',
    {
      url: '/data',
      titleKey: 'nav.dynData',
      icon: Table2,
      domain: 'workspace',
    },
  ],
  [
    'users',
    {
      url: '/users',
      titleKey: 'nav.users',
      icon: Users,
      domain: 'platform',
    },
  ],
  [
    'orgs',
    {
      url: '/orgs',
      titleKey: 'nav.orgs',
      icon: Network,
      domain: 'platform',
    },
  ],
  [
    'orgsync',
    {
      url: '/orgsync',
      titleKey: 'nav.orgsync',
      icon: RefreshCw,
      domain: 'platform',
    },
  ],
  [
    'roles',
    {
      url: '/roles',
      titleKey: 'access.rolePolicies',
      icon: KeyRound,
      domain: 'platform',
    },
  ],
  [
    'simulator',
    {
      url: '/simulator',
      titleKey: 'nav.simulator',
      icon: FlaskConical,
      domain: 'platform',
    },
  ],
  [
    'sso',
    {
      url: '/sso',
      titleKey: 'nav.sso',
      icon: Link2,
      domain: 'platform',
    },
  ],
  [
    'apikeys',
    {
      url: '/api-keys',
      titleKey: 'nav.apiKeys',
      icon: Key,
      domain: 'platform',
    },
  ],
  [
    'models',
    {
      url: '/models',
      titleKey: 'nav.models',
      icon: Boxes,
      domain: 'platform',
    },
  ],
  [
    'audit',
    {
      url: '/audit',
      titleKey: 'nav.audit',
      icon: ScrollText,
      domain: 'platform',
    },
  ],
  [
    'jobs',
    {
      url: '/jobs',
      titleKey: 'nav.jobs',
      icon: Clock,
      domain: 'platform',
    },
  ],
  [
    'ai_models',
    {
      url: '/ai-models',
      titleKey: 'nav.aiModels',
      icon: Sparkles,
      domain: 'platform',
    },
  ],
  [
    'ai_agents',
    {
      url: '/ai/agents',
      titleKey: 'nav.aiAgents',
      icon: Bot,
      domain: 'platform',
    },
  ],
  [
    'ai_skills',
    {
      url: '/ai/skills',
      titleKey: 'nav.aiSkills',
      icon: BookOpen,
      domain: 'platform',
    },
  ],
  [
    'ai_mcp',
    {
      url: '/ai/mcp',
      titleKey: 'nav.aiMcp',
      icon: PlugZap,
      domain: 'platform',
    },
  ],
  [
    'settings',
    {
      url: '/settings',
      titleKey: 'nav.settings',
      icon: Settings,
      domain: 'platform',
    },
  ],
])

const groupTitles = new Map([
  ['menu:workspace', 'nav.overview'],
  ['menu:org', 'nav.orgGroup'],
  ['menu:authz', 'access.center'],
  ['menu:iam', 'access.identity'],
  ['menu:meta', 'nav.metaGroup'],
  ['menu:system', 'nav.systemGroup'],
  ['menu:ai_config', 'nav.aiConfig'],
])

export function registerNavigationRoutes(
  entries: Record<string, NavigationRoute>
): void {
  for (const [key, route] of Object.entries(entries)) {
    navigationRoutes.set(key, route)
  }
}

export function registerNavigationGroups(
  entries: Record<string, string>
): void {
  for (const [code, titleKey] of Object.entries(entries)) {
    groupTitles.set(code, titleKey)
  }
}

export function menuTitleKey(code: string, routeKey: string) {
  return navigationRoutes.get(routeKey)?.titleKey ?? groupTitles.get(code)
}

export function getRouteKey(pathname: string): string | undefined {
  let matchedKey: string | undefined
  let matchedLen = -1
  for (const [key, { url, external }] of navigationRoutes) {
    if (external) continue
    const matches =
      pathname === url || (url !== '/' && pathname.startsWith(`${url}/`))
    if (matches && url.length > matchedLen) {
      matchedKey = key
      matchedLen = url.length
    }
  }
  return matchedKey
}

export function getDomainForUrl(url: string): AppDomain {
  const key = getRouteKey(url)
  if (!key) return 'workspace'
  return navigationRoutes.get(key)?.domain ?? 'workspace'
}
