import { useState } from 'react'
import { useI18n } from '@/i18n'
import { PlugZap, Server, Wrench } from 'lucide-react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { TopBarActions } from '@/components/top-bar-actions'
import { PageHeader } from '@/components/workspace'
import { MCPServersPanel } from './mcp-servers-panel'
import { MCPToolsPanel } from './mcp-tools-panel'

export function AIMcpPage() {
  const { t } = useI18n()
  const [tab, setTab] = useState<'servers' | 'tools'>('servers')

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>
      <Main className='space-y-3'>
        <PageHeader
          title={t('aiConfig.mcpTitle')}
          description={t('aiConfig.mcpDesc')}
          badge={
            <PlugZap className='size-5 text-muted-foreground' aria-hidden />
          }
        />

        <Tabs
          value={tab}
          onValueChange={(v) => setTab(v as 'servers' | 'tools')}
          className='space-y-4'
        >
          <TabsList>
            <TabsTrigger value='servers' className='gap-1.5'>
              <Server className='size-3.5' />
              {t('aiConfig.tabServers')}
            </TabsTrigger>
            <TabsTrigger value='tools' className='gap-1.5'>
              <Wrench className='size-3.5' />
              {t('aiConfig.tabTools')}
            </TabsTrigger>
          </TabsList>
          <TabsContent value='servers'>
            <MCPServersPanel />
          </TabsContent>
          <TabsContent value='tools'>
            <MCPToolsPanel />
          </TabsContent>
        </Tabs>
      </Main>
    </>
  )
}
