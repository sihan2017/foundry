import { useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { ApiError } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import {
  followLoginDestination,
  loginDestination,
} from '@/features/auth/sign-in/login-destination'
import { readSSOCallback } from '@/features/auth/sign-in/sso-callback-params'

export const Route = createFileRoute('/auth/sso-callback')({
  component: SSOCallbackPage,
})

function SSOCallbackPage() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const result = useMemo(
    () => readSSOCallback(window.location.search, window.location.hash),
    []
  )
  const [failed, setFailed] = useState<{
    message: string
    requestId?: string
  } | null>(null)
  const [slow, setSlow] = useState(false)
  const started = useRef(false)
  const errorMessage = result.error || failed?.message || null
  const requestId = failed?.requestId

  useEffect(() => {
    if (errorMessage) return
    const timer = window.setTimeout(() => setSlow(true), 10_000)
    return () => window.clearTimeout(timer)
  }, [errorMessage])

  useEffect(() => {
    if (result.error || started.current) return
    started.current = true
    ;(async () => {
      try {
        const auth = useAuthStore.getState().auth
        await auth.restoreSession(true)
        const current = useAuthStore.getState().auth
        if (!current.authenticated) {
          throw new Error(t('auth.ssoSessionInactive'))
        }
        await current.hydrate()
        const hydrated = useAuthStore.getState().auth
        const destination = loginDestination(
          result.returnTo,
          hydrated.pageAccess,
          hydrated.applications.map((application) => application.id)
        )
        window.history.replaceState(null, '', window.location.pathname)
        toast.success(t('auth.welcomeBack', { name: '' }))
        await followLoginDestination(
          destination,
          async (path) => {
            await navigate({ to: path, replace: true })
          },
          (path) => window.location.assign(path)
        )
      } catch (e) {
        setFailed({
          message: e instanceof Error ? e.message : t('auth.ssoCallbackFail'),
          requestId: e instanceof ApiError ? e.requestId : undefined,
        })
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className='flex min-h-svh items-center justify-center bg-background p-6'>
      <div className='w-full max-w-md rounded-lg border border-border bg-card p-6 text-center text-card-foreground shadow-card'>
        {errorMessage ? (
          <div className='space-y-3' role='alert'>
            <p className='font-medium text-destructive'>
              {t('auth.ssoCallbackFail')}
            </p>
            <p className='text-sm text-muted-foreground'>{errorMessage}</p>
            {requestId ? (
              <p className='font-mono text-xs text-muted-foreground'>
                {t('common.requestId')}: {requestId}
              </p>
            ) : null}
            <Button
              type='button'
              variant='outline'
              size='sm'
              onClick={() => void navigate({ to: '/sign-in' })}
            >
              {t('auth.backToSignIn')}
            </Button>
          </div>
        ) : (
          <div
            className='flex flex-col items-center gap-3'
            role='status'
            aria-busy='true'
          >
            <Loader2
              className='h-6 w-6 animate-spin text-primary'
              aria-hidden='true'
            />
            <p className='text-sm text-muted-foreground'>
              {t('auth.ssoExchanging')}
            </p>
            {slow ? (
              <div className='space-y-2 pt-2'>
                <p className='text-xs text-muted-foreground'>
                  {t('auth.callbackSlowHint')}
                </p>
                <Button
                  type='button'
                  variant='outline'
                  size='sm'
                  onClick={() => void navigate({ to: '/sign-in' })}
                >
                  {t('auth.backToSignIn')}
                </Button>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  )
}
