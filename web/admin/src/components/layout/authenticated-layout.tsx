import { Outlet } from '@tanstack/react-router'
import { getCookie } from '@/lib/cookies'
import { cn } from '@/lib/utils'
import { AgentCopilotProvider } from '@/context/agent-provider'
import { LayoutProvider } from '@/context/layout-provider'
import { SearchProvider } from '@/context/search-provider'
import { SidebarInset, SidebarProvider } from '@/components/ui/sidebar'
import { AppSidebar } from '@/components/layout/app-sidebar'
import { SkipToMain } from '@/components/skip-to-main'
import { AgentCopilotDrawer } from '@/features/agent/agent-copilot'

type AuthenticatedLayoutProps = {
  children?: React.ReactNode
}

export function AuthenticatedLayout({ children }: AuthenticatedLayoutProps) {
  const defaultOpen = getCookie('sidebar_state') !== 'false'
  return (
    <AgentCopilotProvider>
      <SearchProvider>
        <LayoutProvider>
          <SidebarProvider defaultOpen={defaultOpen}>
            <SkipToMain />
            <AppSidebar />
            <div className='flex min-w-0 flex-1'>
              <SidebarInset
                className={cn(
                  '@container/content w-auto min-w-0 flex-1 overflow-x-clip',
                  'has-data-[layout=fixed]:h-svh'
                )}
              >
                {children ?? <Outlet />}
              </SidebarInset>
              <AgentCopilotDrawer />
            </div>
          </SidebarProvider>
        </LayoutProvider>
      </SearchProvider>
    </AgentCopilotProvider>
  )
}
