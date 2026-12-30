import { useMemo, useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { ChevronsUpDown, RefreshCw, Search } from 'lucide-react'
import { ApiError, apiGet } from '@/lib/api-client'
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

export interface PermissionDef {
  code: string
  name: string
  type: string
  resource_type: string
}

interface PermissionMultiSelectProps {
  value: string[]
  onChange: (perms: string[]) => void
  className?: string
  options?: PermissionDef[]
}

export function PermissionMultiSelect({
  value,
  onChange,
  className,
  options,
}: PermissionMultiSelectProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [keyword, setKeyword] = useState('')

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['permissions'],
    enabled: !options,
    queryFn: () => apiGet<PermissionDef[]>('/api/v1/permissions'),
    staleTime: 60_000,
  })

  const filtered = useMemo(() => {
    const permissions = options ?? data ?? []
    const kw = keyword.trim().toLowerCase()
    if (!kw) return permissions
    return permissions.filter(
      (p) =>
        p.code.toLowerCase().includes(kw) || p.name.toLowerCase().includes(kw)
    )
  }, [data, keyword, options])

  const toggle = (code: string) => {
    onChange(
      value.includes(code) ? value.filter((x) => x !== code) : [...value, code]
    )
  }

  const requestId = error instanceof ApiError ? error.requestId : undefined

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
                {t('common.selectPermissions')}
              </span>
            ) : (
              value.slice(0, 3).map((code) => (
                <Badge
                  key={code}
                  variant='secondary'
                  className='font-mono text-[10px]'
                >
                  {code}
                </Badge>
              ))
            )}
            {value.length > 3 ? (
              <Badge variant='outline' className='tabular-nums'>
                +{value.length - 3}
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
            placeholder={t('common.search')}
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            className='h-8 pl-7 text-xs'
          />
        </div>
        <div className='relative'>
          {!options && isFetching && !isLoading ? (
            <div
              role='progressbar'
              aria-label={t('common.loading')}
              className='motion-indeterminate-track pointer-events-none absolute inset-x-0 top-0 z-10'
            >
              <div className='motion-indeterminate-bar' />
            </div>
          ) : null}
          <div className='max-h-64 space-y-1 overflow-y-auto overscroll-contain'>
            {!options && isLoading ? (
              <div className='space-y-1.5 py-1' role='status' aria-busy='true'>
                <Skeleton className='h-8 w-full' />
                <Skeleton className='h-8 w-full' />
                <Skeleton className='h-8 w-full' />
              </div>
            ) : !options && error ? (
              <div className='space-y-2 py-4 text-center text-xs text-destructive'>
                <p>
                  {error instanceof Error
                    ? error.message
                    : t('common.loadFailed')}
                </p>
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
                  onClick={() => void refetch()}
                >
                  {!isFetching ? <RefreshCw className='size-3' /> : null}
                  {t('common.retry')}
                </Button>
              </div>
            ) : filtered.length === 0 ? (
              <div className='py-6 text-center text-xs text-muted-foreground'>
                {t('common.noResults')}
              </div>
            ) : (
              filtered.map((p) => {
                const checked = value.includes(p.code)
                return (
                  <button
                    key={p.code}
                    type='button'
                    role='option'
                    aria-selected={checked}
                    onClick={() => toggle(p.code)}
                    className='flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-start text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'
                  >
                    <Checkbox
                      checked={checked}
                      tabIndex={-1}
                      aria-hidden='true'
                      className='pointer-events-none size-3.5 shrink-0'
                    />
                    <div className='min-w-0 flex-1'>
                      <div className='truncate font-medium'>{p.name}</div>
                      <div className='truncate font-mono text-[10px] text-muted-foreground'>
                        {p.code}
                      </div>
                    </div>
                    <Badge variant='outline' className='shrink-0 text-[9px]'>
                      {p.type}
                    </Badge>
                  </button>
                )
              })
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
