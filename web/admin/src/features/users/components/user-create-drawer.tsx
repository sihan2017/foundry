import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'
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
import { OrgTreeSelect } from '@/components/pickers/org-tree-select'
import { QueryState } from '@/components/query-state'
import { DetailDrawer } from '@/components/workspace'
import { type FieldAccessMap } from '@/features/access/types'
import { PersonnelFields } from './personnel-fields'
import type { CreateUserFormState, PositionItem } from './user-types'

interface UserCreateDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: CreateUserFormState
  onChange: (next: CreateUserFormState) => void
  positions: PositionItem[]
  createAccess?: { allowed: boolean; fields: FieldAccessMap }
  isCheckingContext: boolean
  contextError: Error | null
  onRetryContext: () => void
  canSubmit: boolean
  isPending: boolean
  onSubmit: () => void
}

export function UserCreateDrawer({
  open,
  onOpenChange,
  form,
  onChange,
  positions,
  createAccess,
  isCheckingContext,
  contextError,
  onRetryContext,
  canSubmit,
  isPending,
  onSubmit,
}: UserCreateDrawerProps) {
  const { t } = useI18n()

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) onOpenChange(false)
      }}
      title={t('users.createTitle')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            disabled={isPending}
            onClick={() => onOpenChange(false)}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='user-create-form'
            loading={isPending}
            disabled={!canSubmit}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id='user-create-form'
        onSubmit={(e) => {
          e.preventDefault()
          if (canSubmit && !isPending) onSubmit()
        }}
        className='grid gap-3'
      >
        <div className='space-y-1'>
          <Label className='text-xs'>{t('users.primaryOrg')}</Label>
          <OrgTreeSelect
            value={form.primary_org_id || null}
            onChange={(id) =>
              onChange({
                ...form,
                primary_org_id: id || '',
                phone: '',
                email: '',
              })
            }
          />
          {form.primary_org_id && (
            <QueryState
              isLoading={isCheckingContext}
              error={contextError}
              onRetry={onRetryContext}
              skeleton={<Skeleton className='h-4 w-48' />}
            >
              {createAccess && !createAccess.allowed && (
                <p className='text-sm text-destructive'>
                  {t('access.createOutsideScope')}
                </p>
              )}
            </QueryState>
          )}
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('users.empCode')}</Label>
            <Input
              placeholder='EMP10001'
              value={form.code}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
            />
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('auth.username')}</Label>
            <Input
              value={form.username}
              onChange={(e) => onChange({ ...form, username: e.target.value })}
            />
          </div>
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('users.displayName')}</Label>
            <Input
              value={form.display_name}
              onChange={(e) =>
                onChange({ ...form, display_name: e.target.value })
              }
            />
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('users.gender')}</Label>
            <Select
              value={form.gender}
              onValueChange={(v) => onChange({ ...form, gender: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='male'>{t('users.male')}</SelectItem>
                <SelectItem value='female'>{t('users.female')}</SelectItem>
                <SelectItem value='unknown'>{t('users.unknown')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <PersonnelFields
            fields={createAccess?.fields}
            values={form}
            onChange={(field, value) => onChange({ ...form, [field]: value })}
          />
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('users.jobTitle')}</Label>
            <Input
              value={form.title}
              onChange={(e) => onChange({ ...form, title: e.target.value })}
            />
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('auth.password')}</Label>
            <Input
              type='password'
              value={form.password}
              onChange={(e) => onChange({ ...form, password: e.target.value })}
            />
            {form.password.length > 0 && form.password.length < 8 && (
              <p className='text-xs text-destructive'>
                {t('users.passwordMin')}
              </p>
            )}
          </div>
        </div>
        <div className='space-y-1'>
          <Label className='text-xs'>{t('users.position')}</Label>
          <Select
            value={form.position_id}
            onValueChange={(v) => onChange({ ...form, position_id: v })}
          >
            <SelectTrigger>
              <SelectValue placeholder={t('users.position')} />
            </SelectTrigger>
            <SelectContent>
              {positions.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  [{p.code}] {p.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className='text-xs text-muted-foreground'>
            {t('access.baseRoleHint')}
          </p>
        </div>
      </form>
    </DetailDrawer>
  )
}
