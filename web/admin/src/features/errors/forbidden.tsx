import { useNavigate, useRouter } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'

export function ForbiddenError() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { history } = useRouter()
  return (
    <div className='flex min-h-svh w-full p-6'>
      <div className='m-auto flex w-full max-w-md flex-col items-center justify-center gap-2 text-center'>
        <h1 className='text-[7rem] leading-tight font-bold tabular-nums'>
          403
        </h1>
        <span className='font-medium'>{t('access.forbiddenTitle')}</span>
        <p className='text-sm text-muted-foreground'>
          {t('access.forbiddenHint')}
        </p>
        <div className='mt-6 flex gap-3'>
          <Button
            type='button'
            variant='outline'
            onClick={() => history.go(-1)}
          >
            {t('access.goBack')}
          </Button>
          <Button type='button' onClick={() => void navigate({ to: '/' })}>
            {t('access.goHome')}
          </Button>
        </div>
      </div>
    </div>
  )
}
