import { useNavigate, useRouter } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'

export function UnauthorisedError() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='flex min-h-svh w-full p-6'>
      <div className='m-auto flex w-full max-w-md flex-col items-center justify-center gap-2 text-center'>
        <h1 className='text-[7rem] leading-tight font-bold tabular-nums'>
          401
        </h1>
        <span className='font-medium'>{t('errorPages.unauthorizedTitle')}</span>
        <p className='text-sm text-muted-foreground'>
          {t('errorPages.unauthorizedDesc')}
        </p>
        <div className='mt-6 flex gap-3'>
          <Button
            type='button'
            variant='outline'
            onClick={() => history.go(-1)}
          >
            {t('errorPages.goBack')}
          </Button>
          <Button
            type='button'
            onClick={() => void navigate({ to: '/sign-in' })}
          >
            {t('errorPages.signInAgain')}
          </Button>
        </div>
      </div>
    </div>
  )
}
