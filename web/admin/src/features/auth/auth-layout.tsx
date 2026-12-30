import { useI18n } from '@/i18n'
import { LogoMark } from '@/assets/logo'
import { LanguageSwitch } from '@/components/language-switch'
import { ThemeSwitch } from '@/components/theme-switch'

type AuthLayoutProps = {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  const { t } = useI18n()
  return (
    <div className='relative grid min-h-svh w-full bg-background lg:grid-cols-[1.05fr_1fr]'>
      {/* Left Enterprise Brand Panel */}
      <aside className='relative hidden flex-col justify-between overflow-hidden bg-brand-surface p-11 text-brand-ink lg:flex'>
        <div
          aria-hidden='true'
          className='pointer-events-none absolute inset-0 opacity-35'
          style={{
            backgroundImage:
              'linear-gradient(to right, var(--brand-grid) 1px, transparent 1px), linear-gradient(to bottom, var(--brand-grid) 1px, transparent 1px)',
            backgroundSize: '36px 36px',
          }}
        />
        <div className='relative flex items-center gap-2.5'>
          <div className='flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm'>
            <LogoMark className='size-5' />
          </div>
          <span className='text-sm font-semibold tracking-tight'>
            {t('common.appName')}
          </span>
        </div>

        <div className='relative max-w-md space-y-4'>
          <p className='font-mono text-[11px] font-medium tracking-[0.08em] text-brand-accent uppercase'>
            {t('auth.brandEyebrow')}
          </p>
          <h1 className='text-3xl leading-snug font-semibold tracking-tight text-brand-ink'>
            {t('auth.brandHeadline')}
          </h1>
          <p className='text-sm leading-relaxed text-brand-muted'>
            {t('auth.brandSubtitle')}
          </p>
        </div>

        <div className='relative grid grid-cols-3 gap-4 border-t border-brand-ink/10 pt-6 text-xs text-brand-muted'>
          <div className='space-y-1'>
            <div className='font-semibold text-brand-ink'>
              {t('auth.pillarIdentityTitle')}
            </div>
            <p className='leading-relaxed'>{t('auth.pillarIdentityDesc')}</p>
          </div>
          <div className='space-y-1'>
            <div className='font-semibold text-brand-ink'>
              {t('auth.pillarAuthzTitle')}
            </div>
            <p className='leading-relaxed'>{t('auth.pillarAuthzDesc')}</p>
          </div>
          <div className='space-y-1'>
            <div className='font-semibold text-brand-ink'>
              {t('auth.pillarExtendTitle')}
            </div>
            <p className='leading-relaxed'>{t('auth.pillarExtendDesc')}</p>
          </div>
        </div>
      </aside>

      {/* Right Authentication Column */}
      <div className='relative flex flex-col items-center justify-center px-6 py-10 sm:px-10'>
        <div className='absolute top-4 end-4 flex items-center gap-1'>
          <LanguageSwitch />
          <ThemeSwitch />
        </div>

        <div className='w-full max-w-[400px] space-y-6'>
          <div className='flex items-center justify-center gap-2.5 lg:hidden'>
            <div className='flex size-8 items-center justify-center rounded-md bg-primary text-primary-foreground'>
              <LogoMark className='size-5' />
            </div>
            <span className='text-lg font-semibold tracking-tight'>
              {t('common.appName')}
            </span>
          </div>
          {children}
        </div>
      </div>
    </div>
  )
}
