import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import {
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsUpDown,
  FolderTree,
  RefreshCw,
  Search,
  X,
} from 'lucide-react'
import { ApiError, apiGet } from '@/lib/api-client'
import { flattenOrgTree, type OrgTreeNode } from '@/lib/org-tree'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'

function filterTree(nodes: OrgTreeNode[], q: string): OrgTreeNode[] {
  if (!q) return nodes
  const kw = q.toLowerCase()
  const out: OrgTreeNode[] = []
  for (const n of nodes) {
    const matched =
      n.name.toLowerCase().includes(kw) || n.code.toLowerCase().includes(kw)
    const filteredChildren = n.children ? filterTree(n.children, q) : []
    if (matched || filteredChildren.length > 0) {
      out.push({ ...n, children: filteredChildren })
    }
  }
  return out
}

function PickerSkeletonRows() {
  return (
    <div className='space-y-1.5 py-1' role='status' aria-busy='true'>
      <Skeleton className='h-6 w-full' />
      <Skeleton className='h-6 w-5/6' />
      <Skeleton className='h-6 w-4/5' />
      <Skeleton className='h-6 w-3/4' />
    </div>
  )
}

function PickerErrorState({
  error,
  isFetching,
  onRetry,
}: {
  error: unknown
  isFetching: boolean
  onRetry: () => void
}) {
  const { t } = useI18n()
  const msg = error instanceof Error ? error.message : t('common.loadFailed')
  const requestId = error instanceof ApiError ? error.requestId : undefined
  return (
    <div className='space-y-2 py-4 text-center text-xs text-destructive'>
      <p>{msg}</p>
      {requestId ? (
        <p className='font-mono text-[10px] text-muted-foreground'>
          {t('common.requestId')}: {requestId}
        </p>
      ) : null}
      <Button
        type='button'
        size='sm'
        variant='outline'
        className='h-7 text-xs'
        loading={isFetching}
        onClick={onRetry}
      >
        {!isFetching ? <RefreshCw className='size-3' /> : null}
        {t('common.retry')}
      </Button>
    </div>
  )
}

interface OrgTreeSelectProps {
  value?: string | null
  onChange: (orgId: string | null, node?: OrgTreeNode) => void
  placeholder?: string
  allowClear?: boolean
  className?: string
}

export function OrgTreeSelect({
  value,
  onChange,
  placeholder,
  allowClear = true,
  className,
}: OrgTreeSelectProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const {
    data: tree = [],
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['orgs-tree'],
    queryFn: () => apiGet<OrgTreeNode[]>('/api/v1/orgs/tree'),
    staleTime: 60_000,
  })

  const flat = useMemo(() => flattenOrgTree(tree), [tree])
  const selectedNode = useMemo(
    () => flat.find((o) => o.id === value),
    [flat, value]
  )
  const visibleTree = useMemo(
    () => filterTree(tree, keyword.trim()),
    [tree, keyword]
  )

  const isExpanded = (node: OrgTreeNode) => {
    if (keyword.trim() !== '') return true
    if (node.id in expanded) return expanded[node.id]
    return node.depth < 2
  }

  const renderNodes = (nodes: OrgTreeNode[]) =>
    nodes.map((n) => {
      const hasKids = !!n.children?.length
      const openNode = isExpanded(n)
      const isSelected = value === n.id
      return (
        <div key={n.id}>
          <div
            className={cn(
              'flex items-center gap-1 rounded-sm pe-2 py-0.5 text-xs hover:bg-accent',
              isSelected && 'bg-accent font-medium'
            )}
            style={{ paddingLeft: `${n.depth * 14 + 6}px` }}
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
              onClick={() => {
                setExpanded((prev) => ({ ...prev, [n.id]: !openNode }))
              }}
            >
              {openNode ? (
                <ChevronDown className='h-3.5 w-3.5' aria-hidden='true' />
              ) : (
                <ChevronRight className='h-3.5 w-3.5' aria-hidden='true' />
              )}
            </button>
            <button
              type='button'
              className='flex min-w-0 flex-1 items-center gap-1.5 rounded-sm py-1 text-start focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
              onClick={() => {
                onChange(n.id, n)
                setOpen(false)
              }}
            >
              <span className='min-w-0 flex-1 truncate'>
                {t('common.orgNameCode', { name: n.name, code: n.code })}
              </span>
              <span className='shrink-0 text-[10px] text-muted-foreground tabular-nums'>
                {n.total_user_count}
              </span>
              {isSelected ? (
                <Check
                  className='h-3.5 w-3.5 shrink-0 text-primary'
                  aria-hidden='true'
                />
              ) : null}
            </button>
          </div>
          {hasKids && openNode && renderNodes(n.children!)}
        </div>
      )
    })

  return (
    <div className={cn('flex min-w-0 gap-1.5', className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button
            type='button'
            variant='outline'
            role='combobox'
            aria-expanded={open}
            className='min-w-0 flex-1 justify-between font-normal'
          >
            <span className='flex min-w-0 items-center gap-1.5 truncate'>
              <FolderTree
                className='h-3.5 w-3.5 shrink-0 text-muted-foreground'
                aria-hidden='true'
              />
              {selectedNode ? (
                <span className='truncate'>
                  {t('common.orgNameCode', {
                    name: selectedNode.name,
                    code: selectedNode.code,
                  })}
                </span>
              ) : (
                <span className='text-muted-foreground'>
                  {placeholder || t('common.selectOrg')}
                </span>
              )}
            </span>
            <ChevronsUpDown
              className='h-3.5 w-3.5 shrink-0 opacity-50'
              aria-hidden='true'
            />
          </Button>
        </PopoverTrigger>
        <PopoverContent className='w-80 p-2' align='start'>
          <div className='relative mb-2'>
            <Search
              className='absolute top-2.5 left-2 h-3.5 w-3.5 text-muted-foreground'
              aria-hidden='true'
            />
            <Input
              placeholder={t('common.searchOrg')}
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              className='h-8 pl-7 text-xs'
            />
          </div>
          <div className='relative'>
            {isFetching && !isLoading ? (
              <div
                role='progressbar'
                aria-label={t('common.loading')}
                className='motion-indeterminate-track pointer-events-none absolute inset-x-0 top-0 z-10'
              >
                <div className='motion-indeterminate-bar' />
              </div>
            ) : null}
            <div className='max-h-72 overflow-y-auto overscroll-contain'>
              {isLoading ? (
                <PickerSkeletonRows />
              ) : error ? (
                <PickerErrorState
                  error={error}
                  isFetching={isFetching}
                  onRetry={() => void refetch()}
                />
              ) : visibleTree.length === 0 ? (
                <div className='py-6 text-center text-xs text-muted-foreground'>
                  {t('common.noResults')}
                </div>
              ) : (
                renderNodes(visibleTree)
              )}
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {allowClear && value ? (
        <Button
          type='button'
          size='icon'
          variant='outline'
          className='shrink-0 text-muted-foreground'
          aria-label={t('common.clearOrg')}
          title={t('common.clearOrg')}
          onClick={() => {
            setOpen(false)
            setKeyword('')
            onChange(null)
          }}
        >
          <X aria-hidden='true' />
        </Button>
      ) : null}
    </div>
  )
}

interface OrgTreeMultiSelectProps {
  value: string[]
  onChange: (ids: string[]) => void
  className?: string
}

export function OrgTreeMultiSelect({
  value,
  onChange,
  className,
}: OrgTreeMultiSelectProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')
  const [expanded, setExpanded] = useState<Record<string, boolean>>({})

  const {
    data: tree = [],
    isLoading,
    isFetching,
    error,
    refetch,
  } = useQuery({
    queryKey: ['orgs-tree'],
    queryFn: () => apiGet<OrgTreeNode[]>('/api/v1/orgs/tree'),
    staleTime: 60_000,
  })

  const flat = useMemo(() => flattenOrgTree(tree), [tree])
  const visibleTree = useMemo(
    () => filterTree(tree, keyword.trim()),
    [tree, keyword]
  )

  const isExpanded = (node: OrgTreeNode) => {
    if (keyword.trim() !== '') return true
    if (node.id in expanded) return expanded[node.id]
    return node.depth < 2
  }

  const toggleVal = (id: string) => {
    onChange(
      value.includes(id) ? value.filter((x) => x !== id) : [...value, id]
    )
  }

  const renderNodes = (nodes: OrgTreeNode[]) =>
    nodes.map((n) => {
      const hasKids = !!n.children?.length
      const openNode = isExpanded(n)
      const checked = value.includes(n.id)
      return (
        <div key={n.id}>
          <div
            className='flex items-center gap-1 rounded-sm pe-2 py-0.5 text-xs hover:bg-accent'
            style={{ paddingLeft: `${n.depth * 14 + 6}px` }}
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
              onClick={() => {
                setExpanded((p) => ({ ...p, [n.id]: !openNode }))
              }}
            >
              {openNode ? (
                <ChevronDown className='h-3.5 w-3.5' aria-hidden='true' />
              ) : (
                <ChevronRight className='h-3.5 w-3.5' aria-hidden='true' />
              )}
            </button>
            <button
              type='button'
              role='option'
              aria-selected={checked}
              className='flex min-w-0 flex-1 items-center gap-1.5 rounded-sm py-1 text-start focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
              onClick={() => toggleVal(n.id)}
            >
              <Checkbox
                checked={checked}
                tabIndex={-1}
                aria-hidden='true'
                className='pointer-events-none size-3.5 shrink-0'
              />
              <span className='shrink-0 font-mono text-[10px] text-muted-foreground'>
                {n.code}
              </span>
              <span className='min-w-0 flex-1 truncate'>{n.name}</span>
            </button>
          </div>
          {hasKids && openNode && renderNodes(n.children!)}
        </div>
      )
    })

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type='button'
          variant='outline'
          role='combobox'
          aria-expanded={open}
          className={cn(
            'h-auto min-h-9 w-full justify-between font-normal',
            className
          )}
        >
          <div className='flex flex-wrap gap-1'>
            {value.length === 0 ? (
              <span className='text-muted-foreground'>
                {t('common.selectOrg')}
              </span>
            ) : (
              value.slice(0, 4).map((id) => {
                const n = flat.find((x) => x.id === id)
                return (
                  <Badge key={id} variant='secondary' className='text-xs'>
                    {n ? `${n.code} ${n.name}` : id}
                  </Badge>
                )
              })
            )}
            {value.length > 4 ? (
              <Badge variant='outline' className='tabular-nums'>
                +{value.length - 4}
              </Badge>
            ) : null}
          </div>
          <ChevronsUpDown
            className='h-3.5 w-3.5 shrink-0 opacity-50'
            aria-hidden='true'
          />
        </Button>
      </PopoverTrigger>
      <PopoverContent className='w-80 p-2' align='start'>
        <div className='relative mb-2'>
          <Search
            className='absolute top-2.5 left-2 h-3.5 w-3.5 text-muted-foreground'
            aria-hidden='true'
          />
          <Input
            placeholder={t('common.searchOrg')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className='h-8 pl-7 text-xs'
          />
        </div>
        <div className='relative'>
          {isFetching && !isLoading ? (
            <div
              role='progressbar'
              aria-label={t('common.loading')}
              className='motion-indeterminate-track pointer-events-none absolute inset-x-0 top-0 z-10'
            >
              <div className='motion-indeterminate-bar' />
            </div>
          ) : null}
          <div className='max-h-72 overflow-y-auto overscroll-contain'>
            {isLoading ? (
              <PickerSkeletonRows />
            ) : error ? (
              <PickerErrorState
                error={error}
                isFetching={isFetching}
                onRetry={() => void refetch()}
              />
            ) : visibleTree.length === 0 ? (
              <div className='py-6 text-center text-xs text-muted-foreground'>
                {t('common.noResults')}
              </div>
            ) : (
              renderNodes(visibleTree)
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
