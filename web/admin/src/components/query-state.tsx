import { type ReactNode } from 'react'
import { useI18n } from '@/i18n'
import { AlertCircle, RefreshCw } from 'lucide-react'
import { ApiError } from '@/lib/api-client'
import { cn } from '@/lib/utils'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'

interface QueryStateProps {
  isLoading?: boolean
  isFetching?: boolean
  isEmpty?: boolean
  error?: unknown
  onRetry?: () => void
  skeleton?: ReactNode
  emptyText?: string
  emptyDescription?: ReactNode
  emptyAction?: ReactNode
  className?: string
  children?: ReactNode
}

export function QueryState({
  isLoading,
  isFetching,
  isEmpty,
  error,
  onRetry,
  skeleton,
  emptyText,
  emptyDescription,
  emptyAction,
  className,
  children,
}: QueryStateProps) {
  const { t } = useI18n()

  if (isLoading) {
    return (
      <div
        className={cn('space-y-3 py-2', className)}
        role='status'
        aria-busy='true'
        aria-label={t('common.loading')}
      >
        {skeleton ?? (
          <>
            <Skeleton className='h-4 w-2/5' />
            <Skeleton className='h-20 w-full' />
            <Skeleton className='h-20 w-full' />
          </>
        )}
      </div>
    )
  }

  if (error) {
    const message =
      error instanceof Error ? error.message : t('common.loadFailed')
    const requestId = error instanceof ApiError ? error.requestId : undefined
    return (
      <Alert variant='destructive' className={cn('my-3', className)}>
        <AlertCircle />
        <AlertTitle>{t('common.loadFailed')}</AlertTitle>
        <AlertDescription>
          <p>{message}</p>
          {requestId && (
            <p className='font-mono text-xs'>
              {t('common.requestId')}: {requestId}
            </p>
          )}
          {onRetry && (
            <Button
              type='button'
              size='sm'
              variant='outline'
              loading={isFetching}
              onClick={onRetry}
            >
              {!isFetching ? <RefreshCw /> : null} {t('common.retry')}
            </Button>
          )}
        </AlertDescription>
      </Alert>
    )
  }

  if (isEmpty) {
    return (
      <div
        className={cn(
          'flex flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground',
          className
        )}
      >
        <p>{emptyText || t('common.noResults')}</p>
        {emptyDescription ? (
          <p className='max-w-md text-xs text-muted-foreground/80'>
            {emptyDescription}
          </p>
        ) : null}
        {emptyAction ? <div className='mt-1'>{emptyAction}</div> : null}
      </div>
    )
  }

  if (isFetching) {
    return (
      <div
        className={cn('relative', className)}
        aria-busy='true'
        data-fetching='true'
      >
        <div
          role='progressbar'
          aria-label={t('common.loading')}
          className='motion-indeterminate-track pointer-events-none absolute inset-x-0 top-0 z-20 rounded-t-md'
        >
          <div className='motion-indeterminate-bar' />
        </div>
        <div className='opacity-75 transition-opacity duration-150'>
          {children}
        </div>
      </div>
    )
  }

  return children
}
