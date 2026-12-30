import { useMemo, useRef, useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { toast } from 'sonner'
import { useAuthStore, type AuthUser } from '@/stores/auth-store'
import { apiGet, apiPut } from '@/lib/api-client'
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { QueryState } from '@/components/query-state'

type Gender = 'male' | 'female' | 'unknown'

interface ProfileDraft {
  display_name: string
  gender: Gender
  phone: string
  email: string
  title: string
  avatar_url: string
  bio: string
}

function toDraft(user: AuthUser | null | undefined): ProfileDraft {
  return {
    display_name: user?.display_name || '',
    gender: (user?.gender as Gender) || 'unknown',
    phone: user?.phone || '',
    email: user?.email || '',
    title: user?.title || '',
    avatar_url:
      user?.avatar_url ||
      `/api/v1/avatar/${user?.code || user?.username || 'ADMIN'}`,
    bio: typeof user?.ext?.bio === 'string' ? user.ext.bio : '',
  }
}

function ProfileSkeleton() {
  return (
    <div className='space-y-4'>
      <Card>
        <CardContent className='flex items-center gap-4 pt-1'>
          <Skeleton className='size-14 rounded-full' />
          <div className='space-y-2'>
            <Skeleton className='h-4 w-36' />
            <Skeleton className='h-4 w-48' />
          </div>
        </CardContent>
      </Card>
      <div className='grid gap-3 sm:grid-cols-2'>
        {Array.from({ length: 6 }).map((_, idx) => (
          <div key={idx} className='space-y-1.5'>
            <Skeleton className='h-3.5 w-20' />
            <Skeleton className='h-9 w-full' />
          </div>
        ))}
      </div>
    </div>
  )
}

export function ProfileForm() {
  const { t } = useI18n()
  const { user, roles, setUser } = useAuthStore((s) => s.auth)
  const displayNameRef = useRef<HTMLInputElement>(null)
  const [displayNameError, setDisplayNameError] = useState('')

  const meQuery = useQuery({
    queryKey: ['me-profile'],
    queryFn: () => apiGet<{ user: AuthUser }>('/api/v1/me'),
  })

  const activeUser = meQuery.data?.user || user
  const serverDraft = useMemo(() => toDraft(activeUser), [activeUser])
  const [edits, setEdits] = useState<Partial<ProfileDraft>>({})
  const form = { ...serverDraft, ...edits }
  const update = <K extends keyof ProfileDraft>(
    key: K,
    value: ProfileDraft[K]
  ) => {
    if (key === 'display_name' && displayNameError) setDisplayNameError('')
    setEdits((prev) => ({ ...prev, [key]: value }))
  }

  const saveMut = useMutation({
    mutationFn: () =>
      apiPut<AuthUser>('/api/v1/me/profile', {
        display_name: form.display_name.trim(),
        gender: form.gender,
        phone: form.phone,
        email: form.email,
        title: form.title,
        avatar_url: form.avatar_url,
        ext: { bio: form.bio },
      }),
    onSuccess: (updated) => {
      setUser(updated)
      setEdits({})
      setDisplayNameError('')
      toast.success(t('settings.profileSaved'))
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const isDirty = Object.keys(edits).length > 0

  const submitProfile = () => {
    if (!form.display_name.trim()) {
      setDisplayNameError(t('settings.displayNameRequired'))
      displayNameRef.current?.focus()
      return
    }
    if (!isDirty || saveMut.isPending) return
    saveMut.mutate()
  }

  return (
    <QueryState
      isLoading={meQuery.isLoading && !activeUser}
      isFetching={meQuery.isFetching}
      error={!activeUser ? meQuery.error : null}
      onRetry={() => void meQuery.refetch()}
      skeleton={<ProfileSkeleton />}
    >
      <form
        className='space-y-4'
        onSubmit={(e) => {
          e.preventDefault()
          submitProfile()
        }}
      >
        <Card>
          <CardContent className='flex flex-wrap items-center gap-4 pt-1'>
            <Avatar className='h-14 w-14 border'>
              <AvatarImage src={form.avatar_url} />
              <AvatarFallback>
                {(form.display_name || 'AD').slice(0, 2).toUpperCase()}
              </AvatarFallback>
            </Avatar>
            <div className='min-w-0 flex-1 space-y-1.5'>
              <div className='flex flex-wrap items-center gap-2'>
                <span className='text-sm font-semibold'>
                  {activeUser?.display_name || activeUser?.username}
                </span>
                {activeUser?.code && (
                  <Badge variant='outline' className='font-mono text-xs'>
                    {activeUser.code}
                  </Badge>
                )}
                <Badge variant='secondary' className='text-xs'>
                  {activeUser?.source || 'local'}
                </Badge>
                {roles.map((r) => (
                  <Badge key={r} className='text-xs'>
                    {r}
                  </Badge>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='space-y-1.5'>
            <Label htmlFor='profile-code'>{t('settings.employeeCode')}</Label>
            <Input
              id='profile-code'
              value={activeUser?.code || ''}
              disabled
              className='bg-muted/40 font-mono'
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='profile-username'>{t('settings.username')}</Label>
            <Input
              id='profile-username'
              value={activeUser?.username || ''}
              disabled
              className='bg-muted/40 font-mono'
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='profile-display-name'>
              {t('settings.displayName')} *
            </Label>
            <Input
              ref={displayNameRef}
              id='profile-display-name'
              value={form.display_name}
              aria-invalid={!!displayNameError}
              onChange={(e) => update('display_name', e.target.value)}
            />
            {displayNameError && (
              <p className='text-xs text-destructive'>{displayNameError}</p>
            )}
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='profile-gender'>{t('settings.gender')}</Label>
            <Select
              value={form.gender}
              onValueChange={(v) => update('gender', v as Gender)}
            >
              <SelectTrigger id='profile-gender'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='male'>{t('settings.genderMale')}</SelectItem>
                <SelectItem value='female'>
                  {t('settings.genderFemale')}
                </SelectItem>
                <SelectItem value='unknown'>
                  {t('settings.genderUnknown')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='profile-phone'>{t('settings.phone')}</Label>
            <Input
              id='profile-phone'
              autoComplete='tel'
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
            />
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='profile-email'>{t('settings.email')}</Label>
            <Input
              id='profile-email'
              type='email'
              autoComplete='email'
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
            />
          </div>
          <div className='space-y-1.5 sm:col-span-2'>
            <Label htmlFor='profile-title'>{t('settings.jobTitle')}</Label>
            <Input
              id='profile-title'
              value={form.title}
              onChange={(e) => update('title', e.target.value)}
            />
          </div>
          <div className='space-y-1.5 sm:col-span-2'>
            <Label htmlFor='profile-bio'>{t('settings.bio')}</Label>
            <Textarea
              id='profile-bio'
              rows={3}
              value={form.bio}
              placeholder={t('settings.bioPlaceholder')}
              onChange={(e) => update('bio', e.target.value)}
              onKeyDown={(e) => {
                if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                  e.preventDefault()
                  submitProfile()
                }
              }}
            />
          </div>
        </div>

        <div className='flex justify-end gap-2'>
          {isDirty && (
            <Button
              type='button'
              variant='outline'
              onClick={() => {
                setEdits({})
                setDisplayNameError('')
              }}
              disabled={saveMut.isPending}
            >
              {t('common.reset')}
            </Button>
          )}
          <Button
            type='submit'
            loading={saveMut.isPending}
            disabled={!isDirty}
          >
            {t('settings.saveProfile')}
          </Button>
        </div>
      </form>
    </QueryState>
  )
}
