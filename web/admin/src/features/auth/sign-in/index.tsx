import { useSearch } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { AuthLayout } from '../auth-layout'
import { UserAuthForm } from './components/user-auth-form'

export function SignIn() {
  const { redirect, return_to } = useSearch({ from: '/(auth)/sign-in' })
  const { t } = useI18n()

  return (
    <AuthLayout>
      <Card className='w-full gap-4 py-6 shadow-card'>
        <CardHeader className='px-6'>
          <CardTitle className='text-lg font-semibold tracking-tight'>
            {t('auth.signInTitle')}
          </CardTitle>
          <CardDescription>{t('auth.signInDescription')}</CardDescription>
        </CardHeader>
        <CardContent className='px-6'>
          <UserAuthForm redirectTo={return_to || redirect} />
        </CardContent>
      </Card>
    </AuthLayout>
  )
}
