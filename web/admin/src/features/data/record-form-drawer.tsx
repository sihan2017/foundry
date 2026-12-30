import { useRef } from 'react'
import { useI18n } from '@/i18n'
import { Badge } from '@/components/ui/badge'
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
import { Textarea } from '@/components/ui/textarea'
import { OrgTreeSelect } from '@/components/pickers/org-tree-select'
import { UserSelect } from '@/components/pickers/user-select'
import { DetailDrawer } from '@/components/workspace'
import type { FieldDef } from '@/features/models/model-types'

export interface DynRecord {
  id: string
  model_name: string
  org_id?: string | null
  org_name?: string
  owner_id: string
  owner_name?: string
  data: Record<string, unknown>
  version: number
  created_at: string
  updated_at: string
}

interface RecordFormDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  editingRecord: DynRecord | null
  fields: FieldDef[]
  fieldLabel: (f: FieldDef) => string
  formOrgId: string
  onFormOrgIdChange: (id: string) => void
  formData: Record<string, unknown>
  onFormDataChange: (next: Record<string, unknown>) => void
  fieldErrors: Record<string, string>
  onFieldErrorsChange: (next: Record<string, string>) => void
  canSubmit: boolean
  isSaving: boolean
  onSubmitValid: () => void
}

export function RecordFormDrawer({
  open,
  onOpenChange,
  editingRecord,
  fields,
  fieldLabel,
  formOrgId,
  onFormOrgIdChange,
  formData,
  onFormDataChange,
  fieldErrors,
  onFieldErrorsChange,
  canSubmit,
  isSaving,
  onSubmitValid,
}: RecordFormDrawerProps) {
  const { t } = useI18n()
  const formRef = useRef<HTMLFormElement>(null)

  const handleSave = () => {
    if (isSaving || !canSubmit) return
    const nextErrors: Record<string, string> = {}
    for (const f of fields) {
      if (!f.required || f.type === 'boolean') continue
      if (!editingRecord && f.default_expr) continue
      const v = formData[f.name]
      if (v === undefined || v === null || String(v).trim() === '') {
        nextErrors[f.name] = t('common.required')
      }
    }
    if (Object.keys(nextErrors).length > 0) {
      onFieldErrorsChange(nextErrors)
      const firstKey = Object.keys(nextErrors)[0]
      const target = formRef.current?.querySelector<HTMLElement>(
        `[data-field="${firstKey}"]`
      )
      target?.focus()
      return
    }
    onFieldErrorsChange({})
    onSubmitValid()
  }

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !isSaving) onOpenChange(false)
      }}
      title={
        editingRecord ? t('dynData.editRecord') : t('dynData.createRecord')
      }
      footer={
        <>
          <Button
            type='button'
            variant='outline'
            disabled={isSaving}
            onClick={() => onOpenChange(false)}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='submit'
            form='dyn-record-form'
            loading={isSaving}
            disabled={!canSubmit}
          >
            {t('common.save')}
          </Button>
        </>
      }
    >
      <form
        ref={formRef}
        id='dyn-record-form'
        onSubmit={(e) => {
          e.preventDefault()
          handleSave()
        }}
        className='space-y-3'
      >
        <div className='space-y-1'>
          <Label className='text-xs'>{t('dynData.orgCol')}</Label>
          <OrgTreeSelect
            value={formOrgId}
            onChange={(v) => onFormOrgIdChange(v || '')}
          />
        </div>

        {fields.map((f) => {
          const val = formData[f.name]
          const errMsg = fieldErrors[f.name]
          const clearFieldError = () => {
            if (errMsg) {
              const next = { ...fieldErrors }
              delete next[f.name]
              onFieldErrorsChange(next)
            }
          }
          return (
            <div key={f.name} className='space-y-1'>
              <div className='flex items-center justify-between'>
                <Label className='text-xs'>
                  {fieldLabel(f)}
                  {f.required && (
                    <span className='ms-1 text-destructive'>*</span>
                  )}
                </Label>
                {!editingRecord && f.default_expr && (
                  <Badge variant='outline' className='font-mono text-[10px]'>
                    default: {f.default_expr}
                  </Badge>
                )}
              </div>

              {f.type === 'text' ? (
                <Textarea
                  rows={3}
                  data-field={f.name}
                  aria-invalid={Boolean(errMsg) || undefined}
                  value={String(val ?? '')}
                  onKeyDown={(e) => {
                    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
                      e.preventDefault()
                      handleSave()
                    }
                  }}
                  onChange={(e) => {
                    clearFieldError()
                    onFormDataChange({ ...formData, [f.name]: e.target.value })
                  }}
                />
              ) : f.type === 'number' ? (
                <Input
                  type='number'
                  data-field={f.name}
                  aria-invalid={Boolean(errMsg) || undefined}
                  className='tabular-nums'
                  value={val !== undefined && val !== null ? String(val) : ''}
                  onChange={(e) => {
                    clearFieldError()
                    onFormDataChange({
                      ...formData,
                      [f.name]:
                        e.target.value === '' ? '' : Number(e.target.value),
                    })
                  }}
                />
              ) : f.type === 'boolean' ? (
                <div className='flex items-center gap-2 pt-1'>
                  <Switch
                    checked={Boolean(val)}
                    onCheckedChange={(c) =>
                      onFormDataChange({ ...formData, [f.name]: c })
                    }
                  />
                </div>
              ) : f.type === 'datetime' ? (
                <Input
                  type='date'
                  data-field={f.name}
                  aria-invalid={Boolean(errMsg) || undefined}
                  value={val ? String(val).slice(0, 10) : ''}
                  onChange={(e) => {
                    clearFieldError()
                    onFormDataChange({ ...formData, [f.name]: e.target.value })
                  }}
                />
              ) : f.type === 'enum' ? (
                <Select
                  value={String(val ?? '')}
                  onValueChange={(v) => {
                    clearFieldError()
                    onFormDataChange({ ...formData, [f.name]: v })
                  }}
                >
                  <SelectTrigger
                    data-field={f.name}
                    aria-invalid={Boolean(errMsg) || undefined}
                  >
                    <SelectValue placeholder={f.default_expr || '...'} />
                  </SelectTrigger>
                  <SelectContent>
                    {(f.enum_values || []).map((ev) => (
                      <SelectItem key={ev} value={ev}>
                        {ev}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : f.type === 'ref' && f.ref_target === 'org.user' ? (
                <UserSelect
                  value={String(val ?? '')}
                  onChange={(v) => {
                    clearFieldError()
                    onFormDataChange({ ...formData, [f.name]: v || '' })
                  }}
                />
              ) : f.type === 'ref' && f.ref_target === 'org.organization' ? (
                <OrgTreeSelect
                  value={String(val ?? '')}
                  onChange={(v) => {
                    clearFieldError()
                    onFormDataChange({ ...formData, [f.name]: v || '' })
                  }}
                />
              ) : (
                <Input
                  data-field={f.name}
                  aria-invalid={Boolean(errMsg) || undefined}
                  value={String(val ?? '')}
                  placeholder={
                    !editingRecord && f.default_expr
                      ? `Auto: ${f.default_expr}`
                      : ''
                  }
                  onChange={(e) => {
                    clearFieldError()
                    onFormDataChange({ ...formData, [f.name]: e.target.value })
                  }}
                />
              )}
              {errMsg ? (
                <p className='text-xs text-destructive'>{errMsg}</p>
              ) : null}
            </div>
          )
        })}
      </form>
    </DetailDrawer>
  )
}
