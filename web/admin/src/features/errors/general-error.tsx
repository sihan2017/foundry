import { useNavigate, useRouter } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

type GeneralErrorProps = React.HTMLAttributes<HTMLDivElement> & {
  minimal?: boolean
  requestId?: string
  onRetry?: () => void
}

export function GeneralError({
  className,
  minimal = false,
  requestId,
  onRetry,
}: GeneralErrorProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className={cn('flex min-h-svh w-full p-6', className)}>
      <div className='m-auto flex w-full max-w-md flex-col items-center justify-center gap-2 text-center'>
        {!minimal && (
          <h1 className='text-[7rem] leading-tight font-bold tabular-nums'>
            500
          </h1>
        )}
        <span className='font-medium'>{t('errorPages.generalTitle')}</span>
        <p className='text-sm text-muted-foreground'>
          {t('errorPages.generalDesc')}
        </p>
        {requestId ? (
          <p className='font-mono text-xs text-muted-foreground'>
            {t('common.requestId')}: {requestId}
          </p>
        ) : null}
        {!minimal && (
          <div className='mt-6 flex flex-wrap justify-center gap-3'>
            <Button
              type='button'
              variant='outline'
              onClick={() => history.go(-1)}
            >
              {t('errorPages.goBack')}
            </Button>
            {onRetry ? (
              <Button type='button' variant='outline' onClick={onRetry}>
                {t('common.retry')}
              </Button>
            ) : null}
            <Button type='button' onClick={() => void navigate({ to: '/' })}>
              {t('errorPages.backHome')}
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}
