import { useId } from 'react'
import { fonts } from '@/config/fonts'
import { useI18n, type Locale } from '@/i18n'
import { toast } from 'sonner'
import { useFont } from '@/context/font-provider'
import { useTheme } from '@/context/theme-provider'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export function AppearanceForm() {
  const { t, locale, setLocale } = useI18n()
  const { font, setFont, resetFont } = useFont()
  const { theme, setTheme } = useTheme()
  const langId = useId()
  const themeId = useId()
  const fontId = useId()

  return (
    <div className='space-y-4'>
      <div className='grid gap-4 sm:grid-cols-2'>
        <div className='space-y-1.5'>
          <Label htmlFor={langId}>{t('settings.langLabel')}</Label>
          <Select value={locale} onValueChange={(v) => setLocale(v as Locale)}>
            <SelectTrigger id={langId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='zh-CN'>{t('lang.zhCN')}</SelectItem>
              <SelectItem value='en-US'>{t('lang.enUS')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-1.5'>
          <Label htmlFor={themeId}>{t('settings.themeLabel')}</Label>
          <Select
            value={theme}
            onValueChange={(v) => setTheme(v as 'light' | 'dark' | 'system')}
          >
            <SelectTrigger id={themeId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='light'>{t('settings.themeLight')}</SelectItem>
              <SelectItem value='dark'>{t('settings.themeDark')}</SelectItem>
              <SelectItem value='system'>
                {t('settings.themeSystem')}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className='space-y-1.5 sm:col-span-2'>
          <Label htmlFor={fontId}>{t('settings.fontLabel')}</Label>
          <Select
            value={font}
            onValueChange={(v) => setFont(v as (typeof fonts)[number])}
          >
            <SelectTrigger id={fontId}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {fonts.map((f) => (
                <SelectItem key={f} value={f} className='capitalize'>
                  {f}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className='flex items-center justify-start pt-2'>
        <Button
          type='button'
          variant='outline'
          onClick={() => {
            resetFont()
            setTheme('system')
            toast.success(t('settings.prefsSaved'))
          }}
        >
          {t('settings.resetDefaults')}
        </Button>
      </div>
    </div>
  )
}
