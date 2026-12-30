import { useMemo, useState } from 'react'
import { useI18n } from '@/i18n'
import { Building2, ChevronDown, ChevronRight, Search } from 'lucide-react'
import { type OrgTreeNode } from '@/lib/org-tree'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Switch } from '@/components/ui/switch'
import { QueryState } from '@/components/query-state'
import { filterOrgTree } from './user-types'

interface UserOrgSidebarProps {
  nodes: OrgTreeNode[]
  isLoading: boolean
  error: Error | null
  onRetry: () => void
  orgId: string
  onSelectOrg: (id: string) => void
  includeChildren: boolean
  onIncludeChildrenChange: (checked: boolean) => void
}

export function UserOrgSidebar({
  nodes,
  isLoading,
  error,
  onRetry,
  orgId,
  onSelectOrg,
  includeChildren,
  onIncludeChildrenChange,
}: UserOrgSidebarProps) {
  const { t } = useI18n()
  const [orgSearch, setOrgSearch] = useState('')
  const [expandedOrgs, setExpandedOrgs] = useState<Record<string, boolean>>({})

  const visibleOrgTree = useMemo(
    () => filterOrgTree(nodes, orgSearch.trim()),
    [nodes, orgSearch]
  )

  const isOrgExpanded = (n: OrgTreeNode) => {
    if (orgSearch.trim() !== '') return true
    if (n.id in expandedOrgs) return expandedOrgs[n.id]
    return n.depth < 2
  }

  const renderTreeNodes = (list: OrgTreeNode[]) =>
    list.map((n) => {
      const hasKids = !!n.children?.length
      const openNode = isOrgExpanded(n)
      const selected = orgId === n.id
      return (
        <div key={n.id}>
          <div
            className={cn(
              'flex items-center gap-1 rounded py-0.5 pe-1.5 text-xs hover:bg-accent',
              selected && 'bg-primary/10 font-medium text-primary'
            )}
            style={{ paddingLeft: `${n.depth * 12 + 4}px` }}
          >
            <button
              type='button'
              aria-expanded={hasKids ? openNode : undefined}
              aria-label={n.name}
              disabled={!hasKids}
              className={cn(
                'flex h-5 w-5 shrink-0 items-center justify-center rounded hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                !hasKids && 'invisible'
              )}
              onClick={() =>
                setExpandedOrgs((p) => ({ ...p, [n.id]: !openNode }))
              }
            >
              {openNode ? (
                <ChevronDown className='h-3 w-3' aria-hidden='true' />
              ) : (
                <ChevronRight className='h-3 w-3' aria-hidden='true' />
              )}
            </button>
            <button
              type='button'
              className='flex min-w-0 flex-1 items-center gap-1 rounded py-0.5 text-start focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
              onClick={() => onSelectOrg(n.id)}
            >
              <span className='min-w-0 flex-1 truncate'>{n.name}</span>
              <span className='shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums'>
                {n.total_user_count}
              </span>
            </button>
          </div>
          {hasKids && openNode && renderTreeNodes(n.children!)}
        </div>
      )
    })

  return (
    <>
      <div className='shrink-0 space-y-2 border-b border-border p-3'>
        <div className='flex flex-wrap items-center justify-between gap-x-2 gap-y-1'>
          <div className='flex items-center gap-1.5 text-xs font-semibold text-foreground'>
            <Building2 className='size-3.5 text-primary' />{' '}
            {t('users.orgTreeTitle')}
          </div>
          <div className='flex items-center gap-1.5 text-[11px]'>
            <span className='text-muted-foreground'>
              {t('users.includeSubOrgs')}
            </span>
            <Switch
              checked={includeChildren}
              onCheckedChange={onIncludeChildrenChange}
            />
          </div>
        </div>
        <div className='relative'>
          <Search className='absolute top-2 left-2.5 size-3.5 text-muted-foreground' />
          <Input
            className='h-8 pl-8 text-xs'
            placeholder={t('common.searchOrg')}
            value={orgSearch}
            onChange={(e) => setOrgSearch(e.target.value)}
          />
        </div>
      </div>
      <div className='min-h-0 flex-1 space-y-0.5 overflow-y-auto overscroll-contain p-2'>
        <button
          type='button'
          onClick={() => onSelectOrg('')}
          className={cn(
            'mb-1 flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-xs transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
            orgId === '' && 'bg-primary/10 font-semibold text-primary'
          )}
        >
          <span>{t('users.allOrgs')}</span>
        </button>
        <QueryState
          isLoading={isLoading}
          error={error}
          onRetry={onRetry}
          skeleton={
            <div className='space-y-1.5 py-1'>
              <Skeleton className='h-6 w-full' />
              <Skeleton className='h-6 w-5/6' />
              <Skeleton className='h-6 w-4/5' />
              <Skeleton className='h-6 w-3/4' />
            </div>
          }
        >
          {renderTreeNodes(visibleOrgTree)}
        </QueryState>
      </div>
    </>
  )
}
