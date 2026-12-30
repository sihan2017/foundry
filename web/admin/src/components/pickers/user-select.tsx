import { useEffect, useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import {
  Check,
  ChevronsUpDown,
  RefreshCw,
  Search,
  User as UserIcon,
  X,
} from 'lucide-react'
import { ApiError, apiGet } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { Skeleton } from '@/components/ui/skeleton'

interface UserOption {
  id: string
  code: string
  username: string
  display_name: string
  avatar_url: string
  primary_org_name?: string
  title?: string
}

interface UserSelectProps {
  value?: string | null
  valueLabel?: string
  onChange: (userId: string | null, user?: UserOption) => void
  placeholder?: string
  allowClear?: boolean
  className?: string
}

export function UserSelect({
  value,
  valueLabel,
  onChange,
  placeholder,
  allowClear = true,
  className,
}: UserSelectProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [debounced, setDebounced] = useState('')
  const [cachedSelected, setCachedSelected] = useState<UserOption | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(input.trim()), 200)
    return () => clearTimeout(timer)
  }, [input])

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: ['user-picker', debounced],
    queryFn: () =>
      apiGet<{ items: UserOption[] }>('/api/v1/users', {
        page: 1,
        page_size: 20,
        keyword: debounced,
      }),
    enabled: open,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  })

  const { data: selectedFetch } = useQuery({
    queryKey: ['user-picker-by-id', value],
    queryFn: () => apiGet<UserOption>(`/api/v1/users/${value}`),
    enabled: !!value && !cachedSelected && !valueLabel,
    staleTime: 60_000,
  })

  const displayUser =
    cachedSelected && cachedSelected.id === value
      ? cachedSelected
      : selectedFetch && selectedFetch.id === value
        ? selectedFetch
        : data?.items?.find((u) => u.id === value)

  const requestId = error instanceof ApiError ? error.requestId : undefined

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
            <span className='flex min-w-0 items-center gap-2 truncate'>
              {displayUser ? (
                <>
                  <Avatar className='h-5 w-5 shrink-0 rounded-md'>
                    <AvatarImage src={displayUser.avatar_url} />
                    <AvatarFallback className='text-[10px]'>
                      {displayUser.display_name.slice(0, 1)}
                    </AvatarFallback>
                  </Avatar>
                  <span className='truncate'>
                    {displayUser.display_name}{' '}
                    <span className='font-mono text-xs text-muted-foreground'>
                      [{displayUser.code}]
                    </span>
                  </span>
                </>
              ) : value && valueLabel ? (
                <span className='truncate'>{valueLabel}</span>
              ) : (
                <>
                  <UserIcon
                    className='h-3.5 w-3.5 shrink-0 text-muted-foreground'
                    aria-hidden='true'
                  />
                  <span className='text-muted-foreground'>
                    {placeholder || t('common.selectUser')}
                  </span>
                </>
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
              placeholder={t('common.searchUser')}
              value={input}
              onChange={(e) => setInput(e.target.value)}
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
            <div className='max-h-64 space-y-0.5 overflow-y-auto overscroll-contain'>
              {isLoading ? (
                <div className='space-y-1.5 py-1' role='status' aria-busy='true'>
                  <Skeleton className='h-9 w-full' />
                  <Skeleton className='h-9 w-full' />
                  <Skeleton className='h-9 w-full' />
                </div>
              ) : error ? (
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
              ) : !data?.items?.length ? (
                <div className='py-6 text-center text-xs text-muted-foreground'>
                  {t('common.noResults')}
                </div>
              ) : (
                data.items.map((u) => {
                  const selected = value === u.id
                  return (
                    <button
                      key={u.id}
                      type='button'
                      className={cn(
                        'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-xs hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden',
                        selected && 'bg-accent'
                      )}
                      onClick={() => {
                        setCachedSelected(u)
                        onChange(u.id, u)
                        setOpen(false)
                      }}
                    >
                      <Avatar className='h-6 w-6 shrink-0 rounded-md'>
                        <AvatarImage src={u.avatar_url} />
                        <AvatarFallback className='text-[10px]'>
                          {u.display_name.slice(0, 1)}
                        </AvatarFallback>
                      </Avatar>
                      <div className='min-w-0 flex-1'>
                        <div className='flex items-center gap-1.5 truncate font-medium'>
                          <span>{u.display_name}</span>
                          <span className='font-mono text-[10px] text-muted-foreground'>
                            {u.code}
                          </span>
                        </div>
                        <div className='truncate text-[10px] text-muted-foreground'>
                          @{u.username}{' '}
                          {u.primary_org_name ? `· ${u.primary_org_name}` : ''}
                        </div>
                      </div>
                      {selected ? (
                        <Check
                          className='h-3.5 w-3.5 shrink-0 text-primary'
                          aria-hidden='true'
                        />
                      ) : null}
                    </button>
                  )
                })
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
          aria-label={t('common.clear')}
          title={t('common.clear')}
          onClick={() => {
            setOpen(false)
            setCachedSelected(null)
            onChange(null)
          }}
        >
          <X aria-hidden='true' />
        </Button>
      ) : null}
    </div>
  )
}
