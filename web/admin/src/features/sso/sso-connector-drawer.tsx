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
import { Switch } from '@/components/ui/switch'
import { PasswordInput } from '@/components/password-input'
import { DetailDrawer } from '@/components/workspace/detail-drawer'
import {
  CONNECTOR_PRESETS,
  EMPTY_CONNECTOR_FORM,
  type ConnectorFormState,
  type DirectoryOption,
} from './sso-types'

interface SsoConnectorDrawerProps {
  open: boolean
  onClose: () => void
  form: ConnectorFormState
  onChange: (next: ConnectorFormState) => void
  canSubmit: boolean
  canWriteSecret: boolean
  canListDirectories: boolean
  directories: DirectoryOption[]
  directoriesError: Error | null
  isPending: boolean
  onSubmit: () => void
}

export function SsoConnectorDrawer({
  open,
  onClose,
  form,
  onChange,
  canSubmit,
  canWriteSecret,
  canListDirectories,
  directories,
  directoriesError,
  isPending,
  onSubmit,
}: SsoConnectorDrawerProps) {
  const { t } = useI18n()
  const directoriesByID = new Map(directories.map((d) => [d.id, d]))
  const submitDisabled =
    !canSubmit ||
    !form.code.trim() ||
    !form.name.trim() ||
    !form.client_id.trim()

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => !nextOpen && !isPending && onClose()}
      className='sm:max-w-2xl'
      title={t(form.id ? 'sso.editConnector' : 'sso.addConnector')}
      description={t('sso.connectorHint')}
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            onClick={onClose}
            disabled={isPending}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='sso-connector-form'
            loading={isPending}
            disabled={submitDisabled}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        id='sso-connector-form'
        onSubmit={(e) => {
          e.preventDefault()
          if (!submitDisabled && !isPending) onSubmit()
        }}
        className='space-y-3'
      >
        <div className='grid gap-1'>
          <Label className='text-xs'>{t('sso.presetLabel')}</Label>
          <Select
            onValueChange={(k) => {
              const p = CONNECTOR_PRESETS[k]
              if (p) {
                onChange({ ...EMPTY_CONNECTOR_FORM, ...form, ...p })
              }
            }}
          >
            <SelectTrigger>
              <SelectValue placeholder='OIDC / OAuth2 / WeCom / DingTalk / Feishu' />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value='oidc'>{t('sso.presetOidc')}</SelectItem>
              <SelectItem value='wecom'>{t('sso.presetWecom')}</SelectItem>
              <SelectItem value='dingtalk'>
                {t('sso.presetDingtalk')}
              </SelectItem>
              <SelectItem value='feishu'>{t('sso.presetFeishu')}</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className='grid grid-cols-2 gap-2'>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('sso.code')}</Label>
            <Input
              placeholder='corp-oidc'
              value={form.code}
              onChange={(e) => onChange({ ...form, code: e.target.value })}
            />
          </div>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('sso.protocol')}</Label>
            <Select
              value={form.type}
              onValueChange={(v) => onChange({ ...form, type: v })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='oidc'>OIDC</SelectItem>
                <SelectItem value='oauth2'>OAuth2</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className='grid gap-1'>
          <Label className='text-xs'>{t('sso.name')}</Label>
          <Input
            value={form.name}
            onChange={(e) => onChange({ ...form, name: e.target.value })}
          />
        </div>

        {form.type === 'oidc' ? (
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('sso.issuer')}</Label>
            <Input
              placeholder='https://idp.corp.com/realms/main'
              value={form.issuer}
              onChange={(e) => onChange({ ...form, issuer: e.target.value })}
            />
          </div>
        ) : (
          <>
            <div className='grid gap-1'>
              <Label className='text-xs'>Auth URL</Label>
              <Input
                value={form.auth_url}
                onChange={(e) =>
                  onChange({ ...form, auth_url: e.target.value })
                }
              />
            </div>
            <div className='grid gap-1'>
              <Label className='text-xs'>Token URL</Label>
              <Input
                value={form.token_url}
                onChange={(e) =>
                  onChange({ ...form, token_url: e.target.value })
                }
              />
            </div>
            <div className='grid gap-1'>
              <Label className='text-xs'>UserInfo URL</Label>
              <Input
                value={form.userinfo_url}
                onChange={(e) =>
                  onChange({ ...form, userinfo_url: e.target.value })
                }
              />
            </div>
            <details className='rounded border bg-muted/20 p-2.5'>
              <summary className='cursor-pointer text-xs font-medium text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-hidden'>
                {t('sso.advancedTitle')}
              </summary>
              <div className='mt-2.5 space-y-2.5'>
                <p className='text-xs text-muted-foreground'>
                  {t('sso.advancedHint')}
                </p>
                <div className='grid grid-cols-2 gap-2'>
                  <div className='grid gap-1'>
                    <Label className='text-xs'>{t('sso.tokenMethod')}</Label>
                    <Select
                      value={form.token_method}
                      onValueChange={(v) =>
                        onChange({ ...form, token_method: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='POST'>POST</SelectItem>
                        <SelectItem value='GET'>GET</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className='grid gap-1'>
                    <Label className='text-xs'>
                      {t('sso.userinfoTokenIn')}
                    </Label>
                    <Select
                      value={form.userinfo_token_in}
                      onValueChange={(v) =>
                        onChange({ ...form, userinfo_token_in: v })
                      }
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='header'>
                          Authorization: Bearer
                        </SelectItem>
                        <SelectItem value='query'>
                          Query (?access_token=)
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>
                <div className='grid grid-cols-2 gap-2'>
                  <div className='grid gap-1'>
                    <Label className='text-xs'>{t('sso.successPath')}</Label>
                    <Input
                      placeholder='code'
                      value={form.userinfo_success_path}
                      onChange={(e) =>
                        onChange({
                          ...form,
                          userinfo_success_path: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className='grid gap-1'>
                    <Label className='text-xs'>{t('sso.successValue')}</Label>
                    <Input
                      placeholder='0'
                      value={form.userinfo_success_value}
                      onChange={(e) =>
                        onChange({
                          ...form,
                          userinfo_success_value: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>
                <div className='grid gap-1'>
                  <Label className='text-xs font-medium'>
                    {t('sso.claimMappingTitle')}
                  </Label>
                  <p className='text-xs text-muted-foreground'>
                    {t('sso.claimMappingHint')}
                  </p>
                </div>
                {(
                  [
                    ['claim_sub', 'sub (uniqueNo)'],
                    ['claim_username', 'username'],
                    ['claim_name', 'name / displayName'],
                    ['claim_email', 'email'],
                    ['claim_phone', 'phone'],
                    ['claim_avatar_url', 'avatar'],
                  ] as Array<[keyof ConnectorFormState, string]>
                ).map(([key, ph]) => (
                  <div key={key} className='grid gap-1'>
                    <Label className='text-xs'>{key}</Label>
                    <Input
                      placeholder={ph}
                      value={form[key] as string}
                      onChange={(e) =>
                        onChange({ ...form, [key]: e.target.value })
                      }
                    />
                  </div>
                ))}
              </div>
            </details>
          </>
        )}

        <div className='grid grid-cols-2 gap-2'>
          <div className='grid gap-1'>
            <Label className='text-xs'>{t('sso.clientId')}</Label>
            <Input
              value={form.client_id}
              onChange={(e) => onChange({ ...form, client_id: e.target.value })}
            />
          </div>
          {canWriteSecret && (
            <div className='grid gap-1'>
              <Label htmlFor='sso-secret' className='text-xs'>
                {t('sso.clientSecret')}
              </Label>
              <PasswordInput
                id='sso-secret'
                autoComplete='new-password'
                placeholder={form.id ? t('catalog.keepSecret') : undefined}
                value={form.client_secret}
                onChange={(event) =>
                  onChange({ ...form, client_secret: event.target.value })
                }
              />
            </div>
          )}
        </div>

        <div className='space-y-3 rounded-md border bg-muted/30 p-3'>
          <div className='space-y-1'>
            <Label htmlFor='sso-directory'>{t('catalog.ssoDirectory')}</Label>
            <Select
              value={form.sync_config_id || 'none'}
              disabled={!canListDirectories}
              onValueChange={(value) =>
                onChange({
                  ...form,
                  sync_config_id: value === 'none' ? '' : value,
                })
              }
            >
              <SelectTrigger id='sso-directory' className='w-full'>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value='none'>
                  {t('catalog.directoryNone')}
                </SelectItem>
                {!!form.sync_config_id &&
                  !directoriesByID.has(form.sync_config_id) && (
                    <SelectItem value={form.sync_config_id}>
                      {form.sync_config_id}
                    </SelectItem>
                  )}
                {directories.map((directory) => (
                  <SelectItem key={directory.id} value={directory.id}>
                    {directory.name}
                    {!directory.enabled && ` (${t('common.disabled')})`}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {directoriesError && (
              <p className='text-xs text-destructive'>
                {directoriesError.message}
              </p>
            )}
          </div>
          {form.sync_config_id && (
            <div className='space-y-1'>
              <Label htmlFor='sso-external-id'>
                {t('catalog.directoryIDClaim')}
              </Label>
              <Input
                id='sso-external-id'
                placeholder={
                  form.type === 'oidc' ? 'employee_id' : 'data.uniqueNo'
                }
                value={form.claim_external_id}
                onChange={(event) =>
                  onChange({ ...form, claim_external_id: event.target.value })
                }
              />
              <p className='text-xs text-muted-foreground'>
                {t('catalog.directoryMatchHint')}
              </p>
            </div>
          )}
          <div className='flex items-start justify-between gap-2'>
            <div className='space-y-1'>
              <Label htmlFor='sso-registration'>
                {t('catalog.allowRegistration')}
              </Label>
              <p className='text-xs text-muted-foreground'>
                {t('catalog.registrationHint')}
              </p>
            </div>
            <Switch
              id='sso-registration'
              checked={form.auto_create_user}
              onCheckedChange={(value) =>
                onChange({ ...form, auto_create_user: value })
              }
            />
          </div>
        </div>
      </form>
    </DetailDrawer>
  )
}
