import { useI18n } from '@/i18n'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { DetailDrawer } from '@/components/workspace/detail-drawer'
import { type OAuthClientForm, validateOAuthClientForm } from './validate'

const GRANT_OPTIONS = [
  'authorization_code',
  'refresh_token',
  'client_credentials',
]

interface OAuthClientDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: boolean
  form: OAuthClientForm
  onFormChange: (form: OAuthClientForm) => void
  isPending: boolean
  onSubmit: () => void
}

export function OAuthClientDialog({
  open,
  onOpenChange,
  editing,
  form,
  onFormChange,
  isPending,
  onSubmit,
}: OAuthClientDialogProps) {
  const { t } = useI18n()
  const invalid = validateOAuthClientForm(form, editing)

  const toggleGrant = (grant: string, checked: boolean) => {
    const next = checked
      ? [...form.grant_types, grant]
      : form.grant_types.filter((g) => g !== grant)
    onFormChange({ ...form, grant_types: next })
  }

  const handleCtrlEnter = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && !invalid && !isPending) {
      e.preventDefault()
      onSubmit()
    }
  }

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(next) => {
        if (!next && !isPending) onOpenChange(false)
      }}
      className='sm:max-w-xl'
      title={
        editing ? t('oauthClients.editTitle') : t('oauthClients.createTitle')
      }
      description={t('oauthClients.dialogDesc')}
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
            form='oauth-client-form'
            loading={isPending}
            disabled={!!invalid}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id='oauth-client-form'
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid && !isPending) onSubmit()
        }}
        className='space-y-3'
      >
        <div className='grid gap-3 sm:grid-cols-2'>
          <div className='grid gap-1'>
            <Label className='text-xs'>
              {t('oauthClients.clientId')}
              <span className='text-destructive'> *</span>
            </Label>
            <Input
              value={form.id}
              disabled={editing}
              placeholder='report-portal'
              className='font-mono'
              onChange={(e) => onFormChange({ ...form, id: e.target.value })}
            />
            <p className='text-[11px] text-muted-foreground'>
              {editing
                ? t('oauthClients.clientIdImmutable')
                : t('oauthClients.clientIdHint')}
            </p>
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>
              {t('oauthClients.nameLabel')}
              <span className='text-destructive'> *</span>
            </Label>
            <Input
              value={form.name}
              placeholder='Analytics Portal'
              onChange={(e) => onFormChange({ ...form, name: e.target.value })}
            />
          </div>
        </div>

        <div className='flex items-center justify-between rounded border border-border p-2.5'>
          <div>
            <Label className='text-xs'>{t('oauthClients.confidential')}</Label>
            <p className='text-[11px] text-muted-foreground'>
              {form.is_confidential
                ? t('oauthClients.confidentialHint')
                : t('oauthClients.publicHint')}
            </p>
          </div>
          <Switch
            checked={form.is_confidential}
            onCheckedChange={(v) =>
              onFormChange({ ...form, is_confidential: v })
            }
          />
        </div>

        <div className='grid gap-1'>
          <Label className='text-xs'>
            {t('oauthClients.redirectUris')}
            {form.grant_types.includes('authorization_code') && (
              <span className='text-destructive'> *</span>
            )}
          </Label>
          <Textarea
            rows={3}
            className='font-mono text-xs'
            placeholder={
              'https://portal.example.com/auth/callback\nhttp://localhost:5173/auth/callback'
            }
            value={form.redirect_uris}
            onKeyDown={handleCtrlEnter}
            onChange={(e) =>
              onFormChange({ ...form, redirect_uris: e.target.value })
            }
          />
          <p className='text-[11px] text-muted-foreground'>
            {t('oauthClients.redirectHint')}
          </p>
        </div>

        <div className='grid gap-1'>
          <Label className='text-xs'>{t('oauthClients.postLogoutUris')}</Label>
          <Textarea
            rows={2}
            className='font-mono text-xs'
            placeholder='https://portal.example.com/sign-in'
            value={form.post_logout_uris}
            onKeyDown={handleCtrlEnter}
            onChange={(e) =>
              onFormChange({ ...form, post_logout_uris: e.target.value })
            }
          />
        </div>

        <div className='grid gap-1'>
          <Label className='text-xs'>{t('oauthClients.grantTypes')}</Label>
          <div className='flex flex-wrap gap-3'>
            {GRANT_OPTIONS.map((grant) => (
              <label
                key={grant}
                className='flex items-center gap-1.5 font-mono text-xs'
              >
                <Checkbox
                  checked={form.grant_types.includes(grant)}
                  onCheckedChange={(v) => toggleGrant(grant, v === true)}
                />
                {grant}
              </label>
            ))}
          </div>
        </div>

        <div className='grid gap-1'>
          <Label className='text-xs'>{t('oauthClients.scopesLabel')}</Label>
          <Input
            className='font-mono text-xs'
            value={form.scopes}
            onChange={(e) => onFormChange({ ...form, scopes: e.target.value })}
          />
          <p className='text-[11px] text-muted-foreground'>
            {t('oauthClients.scopesHint')}
          </p>
        </div>

        {invalid && (
          <p className='text-xs text-destructive'>
            {t(`oauthClients.errors.${invalid}`)}
          </p>
        )}
      </form>
    </DetailDrawer>
  )
}
