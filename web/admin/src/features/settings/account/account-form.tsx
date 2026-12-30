import { useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore, type CapabilitiesResp } from '@/stores/auth-store'
import { apiGet, apiPut } from '@/lib/api-client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { PasswordInput } from '@/components/password-input'
import { QueryState } from '@/components/query-state'

interface PasswordErrors {
  current?: string
  next?: string
  confirm?: string
}

export function AccountForm() {
  const { t } = useI18n()
  const { roles, permissions } = useAuthStore((s) => s.auth)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<PasswordErrors>({})

  const currentRef = useRef<HTMLInputElement>(null)
  const newRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)

  const meQuery = useQuery({
    queryKey: ['me-principal'],
    queryFn: () =>
      apiGet<{
        principal: {
          kind: string
          id: string
          tenant_id: string
          username: string
          source_ip?: string
        }
      }>('/api/v1/me'),
  })

  const capsQuery = useQuery({
    queryKey: ['me-caps'],
    queryFn: () => apiGet<CapabilitiesResp>('/api/v1/me/permissions'),
  })

  const pwdMut = useMutation({
    mutationFn: () =>
      apiPut('/api/v1/me/password', {
        current_password: currentPassword,
        new_password: newPassword,
      }),
    onSuccess: () => {
      toast.success(t('settings.pwdSaved'))
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setErrors({})
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const activeRoles = capsQuery.data?.roles || roles
  const activePerms = capsQuery.data?.permissions || permissions

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const nextErrors: PasswordErrors = {}
    if (!currentPassword) {
      nextErrors.current = t('settings.currentPwdRequired')
    }
    if (newPassword.length < 8) {
      nextErrors.next = t('settings.newPwdTooShort')
    }
    if (!confirmPassword) {
      nextErrors.confirm = t('settings.confirmPwdRequired')
    } else if (newPassword !== confirmPassword) {
      nextErrors.confirm = t('settings.pwdMismatch')
    }

    setErrors(nextErrors)
    if (nextErrors.current) {
      currentRef.current?.focus()
      return
    }
    if (nextErrors.next) {
      newRef.current?.focus()
      return
    }
    if (nextErrors.confirm) {
      confirmRef.current?.focus()
      return
    }
    pwdMut.mutate()
  }

  return (
    <div className='space-y-4'>
      <QueryState
        isLoading={meQuery.isLoading && capsQuery.isLoading}
        isFetching={meQuery.isFetching || capsQuery.isFetching}
        error={meQuery.error ?? capsQuery.error}
        onRetry={() => {
          void meQuery.refetch()
          void capsQuery.refetch()
        }}
        skeleton={
          <Card>
            <CardHeader className='pb-2'>
              <Skeleton className='h-4 w-44' />
            </CardHeader>
            <CardContent className='space-y-2'>
              <Skeleton className='h-5 w-72' />
              <Skeleton className='h-5 w-48' />
            </CardContent>
          </Card>
        }
      >
        <Card>
          <CardHeader className='pb-2'>
            <CardTitle className='flex items-center gap-2 text-sm'>
              <ShieldCheck className='h-4 w-4 text-primary' />
              {t('settings.principalCard')}
            </CardTitle>
          </CardHeader>
          <CardContent className='space-y-2 text-xs'>
            <div className='flex flex-wrap items-center gap-2'>
              <span className='text-muted-foreground'>
                {t('settings.principalKind')}:
              </span>
              <Badge variant='outline' className='font-mono'>
                {meQuery.data?.principal?.kind || 'user'}
              </Badge>
              <span className='text-muted-foreground'>
                {t('settings.tenant')}:
              </span>
              <Badge variant='secondary' className='font-mono'>
                {meQuery.data?.principal?.tenant_id || 'default'}
              </Badge>
              <span className='text-muted-foreground'>
                {t('settings.effectivePerms')}:
              </span>
              <Badge variant='outline' className='tabular-nums'>
                {activePerms.length}
              </Badge>
            </div>
            <div className='flex flex-wrap items-center gap-1.5'>
              <span className='text-muted-foreground'>
                {t('settings.roles')}:
              </span>
              {activeRoles.map((r) => (
                <Badge key={r}>{r}</Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      </QueryState>

      <form
        onSubmit={handleSubmit}
        noValidate
        className='space-y-3 rounded-lg border p-4'
      >
        <div className='space-y-1.5'>
          <Label htmlFor='account-current-pwd'>{t('settings.currentPwd')}</Label>
          <PasswordInput
            ref={currentRef}
            id='account-current-pwd'
            autoComplete='current-password'
            value={currentPassword}
            aria-invalid={!!errors.current}
            onChange={(e) => {
              setCurrentPassword(e.target.value)
              if (errors.current)
                setErrors((prev) => ({ ...prev, current: undefined }))
            }}
            placeholder='••••••••'
          />
          {errors.current && (
            <p className='text-xs text-destructive'>{errors.current}</p>
          )}
        </div>
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label htmlFor='account-new-pwd'>{t('settings.newPwd')}</Label>
            <PasswordInput
              ref={newRef}
              id='account-new-pwd'
              autoComplete='new-password'
              value={newPassword}
              aria-invalid={!!errors.next}
              onChange={(e) => {
                setNewPassword(e.target.value)
                if (errors.next)
                  setErrors((prev) => ({ ...prev, next: undefined }))
              }}
              placeholder='••••••••'
            />
            {errors.next && (
              <p className='text-xs text-destructive'>{errors.next}</p>
            )}
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='account-confirm-pwd'>
              {t('settings.confirmPwd')}
            </Label>
            <PasswordInput
              ref={confirmRef}
              id='account-confirm-pwd'
              autoComplete='new-password'
              value={confirmPassword}
              aria-invalid={!!errors.confirm}
              onChange={(e) => {
                setConfirmPassword(e.target.value)
                if (errors.confirm)
                  setErrors((prev) => ({ ...prev, confirm: undefined }))
              }}
              placeholder='••••••••'
            />
            {errors.confirm && (
              <p className='text-xs text-destructive'>{errors.confirm}</p>
            )}
          </div>
        </div>
        <div className='flex justify-end'>
          <Button type='submit' loading={pwdMut.isPending}>
            {t('settings.pwdBtn')}
          </Button>
        </div>
      </form>
    </div>
  )
}
