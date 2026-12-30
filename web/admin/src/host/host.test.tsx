import { createRoute } from '@tanstack/react-router'
import { translate } from '@/i18n'
import { Boxes } from 'lucide-react'
import { describe, expect, it } from 'vitest'
import {
  getDomainForUrl,
  getRouteKey,
  menuTitleKey,
  navigationRoutes,
} from '@/components/layout/data/sidebar-data'
import { createFoundryApp, type FoundryExtension } from './index'

describe('foundry frontend host extension seam', () => {
  it('registers extension i18n, navigation routes/groups, and authenticated child routes', () => {
    const ext: FoundryExtension = {
      id: 'sample-ext',
      i18n: {
        'zh-CN': { ext: { group: '示例域', items: '示例项' } },
        'en-US': { ext: { group: 'Sample Domain', items: 'Sample Items' } },
      },
      navigationGroups: {
        'menu:ext': 'ext.group',
      },
      navigationRoutes: {
        ext_root: {
          url: '/ext',
          titleKey: 'ext.group',
          icon: Boxes,
          domain: 'workspace',
        },
        ext_items: {
          url: '/ext/items',
          titleKey: 'ext.items',
          icon: Boxes,
          domain: 'workspace',
        },
      },
      createAuthenticatedRoutes: (parentRoute) => [
        createRoute({
          getParentRoute: () => parentRoute,
          path: '/ext/items',
          component: () => null,
        }),
      ],
    }

    const { router } = createFoundryApp({ extensions: [ext] })

    expect(translate('zh-CN', 'ext.items')).toBe('示例项')
    expect(translate('en-US', 'ext.items')).toBe('Sample Items')
    expect(menuTitleKey('menu:ext', '')).toBe('ext.group')
    expect(navigationRoutes.get('ext_items')?.url).toBe('/ext/items')
    // Longest prefix wins so nested extension routes are not shadowed by parent routes.
    expect(getRouteKey('/ext/items/123')).toBe('ext_items')
    expect(getRouteKey('/ext')).toBe('ext_root')
    expect(getDomainForUrl('/ext/items')).toBe('workspace')

    const routesById = router.routesById as unknown as Record<string, unknown>
    expect(routesById['/_authenticated/ext/items']).toBeDefined()
  })
})
