import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'

export function MaintenanceError() {
  const { t } = useI18n()
  return (
    <div className='flex min-h-svh w-full p-6'>
      <div className='m-auto flex w-full max-w-md flex-col items-center justify-center gap-2 text-center'>
        <h1 className='text-[7rem] leading-tight font-bold tabular-nums'>
          503
        </h1>
        <span className='font-medium'>{t('errorPages.maintenanceTitle')}</span>
        <p className='text-sm text-muted-foreground'>
          {t('errorPages.maintenanceDesc')}
        </p>
        <div className='mt-6 flex gap-3'>
          <Button
            type='button'
            variant='outline'
            onClick={() => window.location.reload()}
          >
            {t('errorPages.reload')}
          </Button>
        </div>
      </div>
    </div>
  )
}
