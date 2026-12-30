import { useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import { useI18n } from '@/i18n'
import { Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { ApiError } from '@/lib/api-client'
import { exchangeOIDCCode } from '@/lib/oidc'
import { Button } from '@/components/ui/button'

export const Route = createFileRoute('/auth/callback')({
  component: OIDCCallbackPage,
})

function OIDCCallbackPage() {
  const navigate = useNavigate()
  const { t } = useI18n()
  const paramError = useMemo(() => {
    const params = new URLSearchParams(window.location.search)
    const errParam = params.get('error')
    if (errParam) return params.get('error_description') || errParam
    if (!params.get('code')) return t('auth.oidcMissingCode')
    return null
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  const [exchangeError, setExchangeError] = useState<{
    message: string
    requestId?: string
  } | null>(null)
  const [slow, setSlow] = useState(false)
  const started = useRef(false)
  const errorMessage = paramError || exchangeError?.message || null
  const requestId = exchangeError?.requestId

  useEffect(() => {
    if (errorMessage) return
    const timer = window.setTimeout(() => setSlow(true), 10_000)
    return () => window.clearTimeout(timer)
  }, [errorMessage])

  useEffect(() => {
    if (paramError || started.current) return
    started.current = true
    const params = new URLSearchParams(window.location.search)
    const code = params.get('code')!
    const state = params.get('state') || ''

    exchangeOIDCCode(code, state)
      .then(async () => {
        // The browser never persists the OAuth token response. A first-party
        // deployment must establish the same HttpOnly admin session as the
        // password and enterprise SSO login paths.
        const { restoreSession, hydrate } = useAuthStore.getState().auth
        await restoreSession(true)
        if (!useAuthStore.getState().auth.authenticated) {
          throw new Error(t('auth.oidcSessionInactive'))
        }
        await hydrate()
        toast.success(t('auth.welcomeBack', { name: '' }))
        navigate({ to: '/', replace: true })
      })
      .catch((err) => {
        setExchangeError({
          message:
            err instanceof Error ? err.message : t('auth.oidcCallbackFail'),
          requestId: err instanceof ApiError ? err.requestId : undefined,
        })
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <div className='flex min-h-svh items-center justify-center bg-background p-6'>
      <div className='w-full max-w-md rounded-lg border border-border bg-card p-6 text-center text-card-foreground shadow-card'>
        {errorMessage ? (
          <div className='space-y-3' role='alert'>
            <p className='font-medium text-destructive'>
              {t('auth.oidcCallbackFail')}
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
              {t('auth.oidcExchanging')}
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
