import { useQuery } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { Copy, RotateCcw } from 'lucide-react'
import { toast } from 'sonner'
import { apiGet } from '@/lib/api-client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { OrgTreeSelect } from '@/components/pickers/org-tree-select'
import { QueryState } from '@/components/query-state'
import { DetailDrawer } from '@/components/workspace'
import { type Contact } from './contacts'
import { PersonnelFields } from './personnel-fields'
import {
  generatePassword,
  type EditUserFormState,
  type UserItem,
} from './user-types'

interface UserEditDrawerProps {
  user: UserItem | null
  form: EditUserFormState
  contacts: Partial<Record<Contact, string>>
  onFormChange: (next: EditUserFormState) => void
  onContactChange: (field: Contact, value: string) => void
  isPending: boolean
  onClose: () => void
  onSubmit: (user: UserItem) => void
}

export function UserEditDrawer({
  user,
  form,
  contacts,
  onFormChange,
  onContactChange,
  isPending,
  onClose,
  onSubmit,
}: UserEditDrawerProps) {
  const { t } = useI18n()

  return (
    <DetailDrawer
      open={!!user}
      onOpenChange={(open) => {
        if (!open && !isPending) onClose()
      }}
      title={t('users.detailTitle')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            disabled={isPending}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='user-edit-form'
            loading={isPending}
            disabled={!user}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      {user && (
        <form
          id='user-edit-form'
          onSubmit={(e) => {
            e.preventDefault()
            if (!isPending) onSubmit(user)
          }}
          className='grid gap-3'
        >
          <Label className='grid gap-1'>
            {t('users.empCode')}
            <Input
              value={form.code}
              onChange={(event) =>
                onFormChange({ ...form, code: event.target.value })
              }
            />
          </Label>
          <Label className='grid gap-1'>
            {t('users.displayName')}
            <Input
              value={form.display_name}
              onChange={(event) =>
                onFormChange({ ...form, display_name: event.target.value })
              }
            />
          </Label>
          <div className='space-y-1'>
            <Label>{t('users.genderFilter')}</Label>
            <Select
              value={form.gender}
              onValueChange={(gender) => onFormChange({ ...form, gender })}
            >
              <SelectTrigger className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {['unknown', 'male', 'female'].map((gender) => (
                  <SelectItem key={gender} value={gender}>
                    {t(`users.${gender}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <PersonnelFields
            fields={user.capabilities.fields}
            existing={user}
            values={contacts}
            onChange={onContactChange}
          />
          <Label className='grid gap-1'>
            {t('users.jobTitle')}
            <Input
              value={form.title}
              onChange={(event) =>
                onFormChange({ ...form, title: event.target.value })
              }
            />
          </Label>
        </form>
      )}
    </DetailDrawer>
  )
}

interface UserTransferDrawerProps {
  user: UserItem
  targetOrg: string | null
  onTargetOrgChange: (id: string | null) => void
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}

export function UserTransferDrawer({
  user,
  targetOrg,
  onTargetOrgChange,
  isPending,
  onClose,
  onConfirm,
}: UserTransferDrawerProps) {
  const { t } = useI18n()

  return (
    <DetailDrawer
      open
      onOpenChange={(open) => {
        if (!open && !isPending) onClose()
      }}
      title={`${t('access.actions.transfer')} · ${user.display_name}`}
      description={t('access.transferHint')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            disabled={isPending}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='button'
            loading={isPending}
            disabled={!targetOrg || targetOrg === user.primary_org_id}
            onClick={onConfirm}
          >
            {t('common.confirm')}
          </Button>
        </>
      }
    >
      <div className='space-y-2'>
        <Label className='text-xs'>{t('users.primaryOrg')}</Label>
        <OrgTreeSelect value={targetOrg} onChange={onTargetOrgChange} />
      </div>
    </DetailDrawer>
  )
}

interface ResetPasswordDialogProps {
  open: boolean
  userName: string
  password: string
  onPasswordChange: (val: string) => void
  isPending: boolean
  onClose: () => void
  onConfirm: () => void
}

export function ResetPasswordDialog({
  open,
  userName,
  password,
  onPasswordChange,
  isPending,
  onClose,
  onConfirm,
}: ResetPasswordDialogProps) {
  const { t } = useI18n()

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !isPending && onClose()}>
      <DialogContent className='max-w-sm'>
        <DialogHeader>
          <DialogTitle>
            {t('users.resetPwdTitle', { name: userName })}
          </DialogTitle>
        </DialogHeader>
        <div className='grid gap-2 py-2'>
          <Label className='text-xs'>{t('users.newPassword')}</Label>
          <div className='flex gap-2'>
            <Input
              readOnly
              className='font-mono'
              value={password}
              aria-label={t('users.newPassword')}
            />
            <Button
              type='button'
              variant='outline'
              size='icon'
              aria-label={t('common.copy')}
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(password)
                  toast.success(t('common.copied'))
                } catch {
                  toast.error(t('common.copyFailed'))
                }
              }}
            >
              <Copy className='h-4 w-4' />
            </Button>
          </div>
          <p className='text-xs text-muted-foreground'>
            {t('users.passwordOnceHint')}
          </p>
          <Button
            type='button'
            variant='ghost'
            size='sm'
            className='w-fit'
            onClick={() => onPasswordChange(generatePassword())}
          >
            <RotateCcw className='mr-1 h-3.5 w-3.5' /> {t('users.regenerate')}
          </Button>
        </div>
        <DialogFooter>
          <Button
            type='button'
            variant='outline'
            disabled={isPending}
            onClick={onClose}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='button'
            loading={isPending}
            disabled={password.length < 8}
            onClick={onConfirm}
          >
            {t('common.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

export function PersonnelDetailDrawer({
  id,
  onClose,
}: {
  id: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const detail = useQuery({
    queryKey: ['personnel-detail', id],
    queryFn: () => apiGet<UserItem>(`/api/v1/users/${id}`),
  })
  const user = detail.data
  return (
    <DetailDrawer
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('access.viewPersonnel')}
    >
      <QueryState
        isLoading={detail.isLoading}
        error={detail.error}
        onRetry={() => void detail.refetch()}
      >
        {user && (
          <dl className='grid grid-cols-2 gap-3.5 text-sm'>
            {Object.entries({
              'users.displayName': user.display_name,
              'auth.username': user.username,
              'users.primaryOrg': user.primary_org_name || '—',
              'users.jobTitle': user.title || '—',
              'users.phone': user.phone,
              'users.email': user.email,
            }).map(
              ([label, value]) =>
                value !== undefined && (
                  <div
                    key={label}
                    className='rounded-md border border-border bg-muted/30 p-3'
                  >
                    <dt className='text-xs text-muted-foreground'>
                      {t(label)}
                    </dt>
                    <dd className='mt-1 font-medium text-foreground'>
                      {value || '—'}
                    </dd>
                  </div>
                )
            )}
          </dl>
        )}
      </QueryState>
    </DetailDrawer>
  )
}
