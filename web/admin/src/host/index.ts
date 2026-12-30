import { createElement } from 'react'
import ReactDOM from 'react-dom/client'
import { QueryCache, QueryClient } from '@tanstack/react-query'
import {
  type AnyRoute,
  type AnyRouter,
  createRouter,
} from '@tanstack/react-router'
import {
  type Locale,
  registerI18nMessages,
  translateCurrent,
  useI18n,
} from '@/i18n'
import { routeTree } from '@/routeTree.gen'
import '@/styles/index.css'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import {
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  getApiErrorStatus,
} from '@/lib/api-client'
import { handleServerError } from '@/lib/handle-server-error'
import { Can } from '@/components/can'
import {
  type AppDomain,
  type NavigationRoute,
  registerNavigationGroups,
  registerNavigationRoutes,
} from '@/components/layout/data/sidebar-data'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { TopBarActions } from '@/components/top-bar-actions'
import {
  DataTableShell,
  DetailDrawer,
  PageHeader,
  RowActions,
  SplitWorkspace,
} from '@/components/workspace'
import { FoundryAppRoot } from './app-root'

export interface FoundryExtension {
  id: string
  i18n?: Partial<Record<Locale, Record<string, unknown>>>
  navigationRoutes?: Record<string, NavigationRoute>
  navigationGroups?: Record<string, string>
  createAuthenticatedRoutes?: (parentRoute: AnyRoute) => AnyRoute[]
}

export interface FoundryAppOptions {
  rootElement?: HTMLElement | null
  basepath?: string
  extensions?: FoundryExtension[]
}

const editorKeys = new Set([
  'roles',
  'role-policy',
  'authz-catalog',
  'menu-configuration',
])

let baseAuthenticatedChildren: AnyRoute[] | null = null

function findAuthenticatedRoute(): AnyRoute | undefined {
  const children = (routeTree as unknown as { children?: AnyRoute[] }).children
  return children?.find((route) => {
    const r = route as unknown as { id?: string; options?: { id?: string } }
    return r.id === '/_authenticated' || r.options?.id === '/_authenticated'
  })
}

function attachExtensionRoutes(extensions: FoundryExtension[]) {
  const authenticatedRoute = findAuthenticatedRoute()
  if (!authenticatedRoute) return routeTree

  const currentChildren = (
    authenticatedRoute as unknown as { children?: AnyRoute[] }
  ).children
  if (!baseAuthenticatedChildren) {
    baseAuthenticatedChildren = [...(currentChildren ?? [])]
  }

  const extraRoutes: AnyRoute[] = []
  for (const ext of extensions) {
    if (ext.createAuthenticatedRoutes) {
      extraRoutes.push(...ext.createAuthenticatedRoutes(authenticatedRoute))
    }
  }

  authenticatedRoute.addChildren([...baseAuthenticatedChildren, ...extraRoutes])
  return routeTree
}

export function registerFoundryExtensions(
  extensions: FoundryExtension[] = []
): AnyRoute {
  for (const ext of extensions) {
    if (ext.i18n) {
      registerI18nMessages(ext.i18n)
    }
    if (ext.navigationRoutes) {
      registerNavigationRoutes(ext.navigationRoutes)
    }
    if (ext.navigationGroups) {
      registerNavigationGroups(ext.navigationGroups)
    }
  }
  return attachExtensionRoutes(extensions) as unknown as AnyRoute
}

export function createFoundryApp(options: FoundryAppOptions = {}) {
  const extensions = options.extensions ?? []
  registerFoundryExtensions(extensions)

  let routerRef: AnyRouter | null = null

  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (import.meta.env.DEV || failureCount >= 2) return false
          const status = getApiErrorStatus(error)
          return (
            status === 0 || status === 408 || status === 429 || status >= 500
          )
        },
        refetchOnWindowFocus: import.meta.env.PROD,
        staleTime: 10 * 1000,
      },
      mutations: {
        onError: (error) => {
          handleServerError(error)
        },
      },
    },
    queryCache: new QueryCache({
      onError: (error) => {
        if (getApiErrorStatus(error) !== 401) return
        const { authenticated, reset } = useAuthStore.getState().auth
        if (
          !authenticated &&
          routerRef?.history.location.pathname === '/sign-in'
        ) {
          return
        }
        reset()
        toast.error(translateCurrent('access.sessionExpired'))
        if (routerRef) {
          const redirect = `${routerRef.history.location.href}`
          void routerRef.navigate({ to: '/sign-in', search: { redirect } })
        }
      },
    }),
  })

  // Authorization changes invalidate row projections and cached lists even when
  // the user's list of permission codes is unchanged (for example a narrower scope).
  useAuthStore.subscribe(({ auth }, { auth: previous }) => {
    if (auth.session !== previous.session) {
      queryClient.clear()
      return
    }
    if (!auth.loaded) return
    const capabilityChanged =
      !previous.loaded ||
      auth.validUntil !== previous.validUntil ||
      auth.permissions.join('|') !== previous.permissions.join('|') ||
      auth.pageAccess.join('|') !== previous.pageAccess.join('|')
    if (capabilityChanged) {
      void queryClient.resetQueries()
    } else if (auth.revision !== previous.revision) {
      // Keep the editor mounted so stale drafts can show their version conflict.
      void queryClient.invalidateQueries({
        predicate: ({ queryKey }) => editorKeys.has(String(queryKey[0])),
      })
      void queryClient.resetQueries({
        predicate: ({ queryKey }) => !editorKeys.has(String(queryKey[0])),
      })
    }
  })

  const router = createRouter({
    routeTree,
    basepath: options.basepath ?? '/admin',
    context: { queryClient },
    defaultPreload: 'intent',
    defaultPreloadStaleTime: 0,
  })
  routerRef = router as unknown as AnyRouter

  return { queryClient, router }
}

export function mountFoundryApp(options: FoundryAppOptions = {}) {
  const { queryClient, router } = createFoundryApp(options)
  const rootElement = options.rootElement ?? document.getElementById('root')
  if (rootElement && !rootElement.innerHTML) {
    const root = ReactDOM.createRoot(rootElement)
    root.render(createElement(FoundryAppRoot, { queryClient, router }))
  }
  return { queryClient, router }
}

export {
  Can,
  DataTableShell,
  DetailDrawer,
  FoundryAppRoot,
  Header,
  Main,
  PageHeader,
  RowActions,
  SplitWorkspace,
  TopBarActions,
  apiDelete,
  apiGet,
  apiPatch,
  apiPost,
  apiPut,
  getApiErrorStatus,
  registerI18nMessages,
  registerNavigationGroups,
  registerNavigationRoutes,
  translateCurrent,
  useAuthStore,
  useI18n,
}
export type { AppDomain, Locale, NavigationRoute }
