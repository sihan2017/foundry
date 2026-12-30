import { useI18n } from '@/i18n'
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
import { UserSelect } from '@/components/pickers/user-select'
import { DetailDrawer } from '@/components/workspace'
import {
  ORG_TYPES,
  type OrgCreateFormState,
  type OrgEditFormState,
  type Position,
  type PositionFormState,
} from './org-types'

interface OrgCreateDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: OrgCreateFormState
  onChange: (next: OrgCreateFormState) => void
  isPending: boolean
  onSubmit: () => void
}

export function OrgCreateDrawer({
  open,
  onOpenChange,
  form,
  onChange,
  isPending,
  onSubmit,
}: OrgCreateDrawerProps) {
  const { t } = useI18n()

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) onOpenChange(false)
      }}
      title={form.parent_id ? t('orgs.createChildOrg') : t('orgs.createRootOrg')}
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
            form='org-create-form'
            loading={isPending}
            disabled={!form.code.trim() || !form.name.trim()}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id='org-create-form'
        onSubmit={(e) => {
          e.preventDefault()
          if (form.code.trim() && form.name.trim() && !isPending) onSubmit()
        }}
        className='grid gap-3.5'
      >
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.parentOrg')}</Label>
          <OrgTreeSelect
            value={form.parent_id}
            onChange={(id) => onChange({ ...form, parent_id: id })}
          />
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-1.5'>
            <Label className='text-xs'>{t('orgs.orgCode')}</Label>
            <Input
              required
              value={form.code}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
            />
          </div>
          <div className='grid gap-1.5'>
            <Label className='text-xs'>{t('orgs.orgType')}</Label>
            <Select
              value={form.org_type}
              onValueChange={(v) => onChange({ ...form, org_type: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORG_TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {t(`orgs.types.${tp}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.orgName')}</Label>
          <Input
            required
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
          />
        </div>
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.leader')}</Label>
          <UserSelect
            value={form.leader_id}
            onChange={(id) => onChange({ ...form, leader_id: id })}
          />
        </div>
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.description')}</Label>
          <Input
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
          />
        </div>
      </form>
    </DetailDrawer>
  )
}

interface OrgEditDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  form: OrgEditFormState
  leaderName?: string
  onChange: (next: OrgEditFormState) => void
  isPending: boolean
  onSubmit: () => void
}

export function OrgEditDrawer({
  open,
  onOpenChange,
  form,
  leaderName,
  onChange,
  isPending,
  onSubmit,
}: OrgEditDrawerProps) {
  const { t } = useI18n()

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) onOpenChange(false)
      }}
      title={t('orgs.editOrg')}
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
            form='org-edit-form'
            loading={isPending}
            disabled={!form.name.trim()}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id='org-edit-form'
        onSubmit={(e) => {
          e.preventDefault()
          if (form.name.trim() && !isPending) onSubmit()
        }}
        className='grid gap-3.5'
      >
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.parentOrg')}</Label>
          <OrgTreeSelect
            value={form.parent_id}
            onChange={(id) => onChange({ ...form, parent_id: id })}
          />
        </div>
        <div className='grid grid-cols-2 gap-3'>
          <div className='grid gap-1.5'>
            <Label className='text-xs'>{t('orgs.orgName')}</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
            />
          </div>
          <div className='grid gap-1.5'>
            <Label className='text-xs'>{t('orgs.orgType')}</Label>
            <Select
              value={form.org_type}
              onValueChange={(v) => onChange({ ...form, org_type: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ORG_TYPES.map((tp) => (
                  <SelectItem key={tp} value={tp}>
                    {t(`orgs.types.${tp}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.leader')}</Label>
          <UserSelect
            value={form.leader_id}
            valueLabel={leaderName}
            onChange={(id) => onChange({ ...form, leader_id: id })}
          />
        </div>
        <div className='grid gap-1.5'>
          <Label className='text-xs'>{t('orgs.description')}</Label>
          <Input
            value={form.description}
            onChange={(e) => onChange({ ...form, description: e.target.value })}
          />
        </div>
      </form>
    </DetailDrawer>
  )
}

interface PositionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingPos: Position | null
  form: PositionFormState
  onChange: (next: PositionFormState) => void
  isPending: boolean
  onSubmit: () => void
}

export function PositionDialog({
  open,
  onOpenChange,
  editingPos,
  form,
  onChange,
  isPending,
  onSubmit,
}: PositionDialogProps) {
  const { t } = useI18n()

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isPending) onOpenChange(false)
      }}
    >
      <DialogContent className='max-w-sm'>
        <DialogHeader>
          <DialogTitle>
            {editingPos ? t('orgs.editPos') : t('orgs.createPos')}
          </DialogTitle>
        </DialogHeader>
        <form
          id='pos-form'
          onSubmit={(e) => {
            e.preventDefault()
            if (
              (editingPos || form.code.trim()) &&
              form.name.trim() &&
              !isPending
            ) {
              onSubmit()
            }
          }}
          className='grid gap-3 py-2'
        >
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('orgs.posCode')}</Label>
            <Input
              required={!editingPos}
              disabled={!!editingPos}
              value={form.code}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
            />
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('orgs.posName')}</Label>
            <Input
              required
              value={form.name}
              onChange={(e) => onChange({ ...form, name: e.target.value })}
            />
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('orgs.posDesc')}</Label>
            <Input
              value={form.description}
              onChange={(e) =>
                onChange({ ...form, description: e.target.value })
              }
            />
          </div>
        </form>
        <DialogFooter>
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
            form='pos-form'
            loading={isPending}
            disabled={(!editingPos && !form.code.trim()) || !form.name.trim()}
          >
            {t('common.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
