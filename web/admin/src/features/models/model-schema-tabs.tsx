import { useI18n } from '@/i18n'
import { Code2, Copy, Plus, ShieldAlert, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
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
import { QueryState } from '@/components/query-state'
import type { FieldDef, ModelDef, ValidationRule } from './model-types'

interface ModelFieldsTabProps {
  fields: FieldDef[]
  canSave: boolean
  onAddField: () => void
  onUpdateField: (idx: number, patch: Partial<FieldDef>) => void
  onRemoveField: (idx: number) => void
}

export function ModelFieldsTab({
  fields,
  canSave,
  onAddField,
  onUpdateField,
  onRemoveField,
}: ModelFieldsTabProps) {
  const { t } = useI18n()

  return (
    <fieldset disabled={!canSave} className='space-y-2'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <p className='text-[11px] text-muted-foreground'>{t('meta.exprHint')}</p>
        <Button
          size='sm'
          variant='outline'
          className='h-7 text-xs'
          onClick={onAddField}
        >
          <Plus className='me-1 h-3.5 w-3.5' />
          {t('meta.addField')}
        </Button>
      </div>

      <div className='overflow-x-auto rounded-md border'>
        <table className='w-full text-xs'>
          <thead className='bg-muted/50 text-muted-foreground'>
            <tr>
              <th className='px-2 py-1.5 text-left'>{t('meta.fieldName')}</th>
              <th className='px-2 py-1.5 text-left'>{t('meta.fieldLabel')}</th>
              <th className='px-2 py-1.5 text-left'>{t('meta.fieldType')}</th>
              <th className='px-2 py-1.5 text-left'>{t('meta.defaultExpr')}</th>
              <th className='px-2 py-1.5 text-left'>
                {t('meta.enumValues')} / {t('meta.refTarget')}
              </th>
              <th className='px-2 py-1.5 text-center'>{t('meta.required')}</th>
              <th className='px-2 py-1.5 text-center'>{t('meta.unique')}</th>
              <th className='px-2 py-1.5 text-center'>
                {t('meta.showInList')}
              </th>
              <th className='px-2 py-1.5 text-right' />
            </tr>
          </thead>
          <tbody className='divide-y'>
            {fields.map((f, idx) => (
              <tr key={idx} className='hover:bg-muted/20'>
                <td className='p-1.5'>
                  <Input
                    value={f.name}
                    className='h-7 w-28 font-mono text-xs'
                    onChange={(e) =>
                      onUpdateField(idx, { name: e.target.value })
                    }
                  />
                </td>
                <td className='p-1.5'>
                  <Input
                    value={f.label}
                    className='h-7 w-28 text-xs'
                    onChange={(e) =>
                      onUpdateField(idx, { label: e.target.value })
                    }
                  />
                </td>
                <td className='p-1.5'>
                  <Select
                    value={f.type}
                    onValueChange={(v) =>
                      onUpdateField(idx, { type: v as FieldDef['type'] })
                    }
                  >
                    <SelectTrigger className='h-7 w-26 text-xs'>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value='string'>string</SelectItem>
                      <SelectItem value='text'>text</SelectItem>
                      <SelectItem value='number'>number</SelectItem>
                      <SelectItem value='boolean'>boolean</SelectItem>
                      <SelectItem value='datetime'>datetime</SelectItem>
                      <SelectItem value='enum'>enum</SelectItem>
                      <SelectItem value='ref'>ref</SelectItem>
                    </SelectContent>
                  </Select>
                </td>
                <td className='p-1.5'>
                  <Input
                    value={f.default_expr || ''}
                    placeholder='seq("PRE") / "val"'
                    className='h-7 w-32 font-mono text-xs'
                    onChange={(e) =>
                      onUpdateField(idx, { default_expr: e.target.value })
                    }
                  />
                </td>
                <td className='p-1.5'>
                  {f.type === 'enum' ? (
                    <Input
                      value={(f.enum_values || []).join(',')}
                      placeholder='a,b,c'
                      className='h-7 w-36 font-mono text-xs'
                      onChange={(e) =>
                        onUpdateField(idx, {
                          enum_values: e.target.value
                            .split(',')
                            .map((s) => s.trim())
                            .filter(Boolean),
                        })
                      }
                    />
                  ) : f.type === 'ref' ? (
                    <Select
                      value={f.ref_target || 'org.user'}
                      onValueChange={(v) =>
                        onUpdateField(idx, { ref_target: v })
                      }
                    >
                      <SelectTrigger className='h-7 w-36 font-mono text-xs'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value='org.user'>org.user</SelectItem>
                        <SelectItem value='org.organization'>
                          org.organization
                        </SelectItem>
                        <SelectItem value='dyn.customer'>
                          dyn.customer
                        </SelectItem>
                      </SelectContent>
                    </Select>
                  ) : (
                    <span className='text-muted-foreground'>—</span>
                  )}
                </td>
                <td className='p-1.5 text-center'>
                  <Checkbox
                    checked={f.required}
                    onCheckedChange={(c) =>
                      onUpdateField(idx, { required: !!c })
                    }
                  />
                </td>
                <td className='p-1.5 text-center'>
                  <Checkbox
                    checked={f.unique}
                    onCheckedChange={(c) =>
                      onUpdateField(idx, {
                        unique: !!c,
                        indexed: !!c || f.indexed,
                      })
                    }
                  />
                </td>
                <td className='p-1.5 text-center'>
                  <Checkbox
                    checked={f.show_in_list}
                    onCheckedChange={(c) =>
                      onUpdateField(idx, { show_in_list: !!c })
                    }
                  />
                </td>
                <td className='p-1.5 text-right'>
                  <Button
                    size='icon'
                    variant='ghost'
                    className='h-7 w-7 text-destructive'
                    aria-label={t('common.delete')}
                    onClick={() => onRemoveField(idx)}
                    disabled={fields.length <= 1}
                  >
                    <Trash2 className='h-3.5 w-3.5' />
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </fieldset>
  )
}

interface ModelRulesTabProps {
  validations: ValidationRule[]
  canSave: boolean
  onAddRule: () => void
  onChangeValidations: (next: ValidationRule[]) => void
}

export function ModelRulesTab({
  validations,
  canSave,
  onAddRule,
  onChangeValidations,
}: ModelRulesTabProps) {
  const { t } = useI18n()

  return (
    <fieldset disabled={!canSave} className='space-y-2'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
          <ShieldAlert className='h-4 w-4 text-warning' />
          <span>{t('meta.exprHint')}</span>
        </div>
        <Button
          size='sm'
          variant='outline'
          className='h-7 text-xs'
          onClick={onAddRule}
        >
          <Plus className='me-1 h-3.5 w-3.5' />
          {t('meta.addRule')}
        </Button>
      </div>
      <div className='space-y-2'>
        {validations.map((rule, idx) => (
          <div
            key={idx}
            className='grid gap-2 rounded-md border p-2.5 sm:grid-cols-12'
          >
            <div className='sm:col-span-3'>
              <Label className='text-[11px]'>{t('meta.ruleName')}</Label>
              <Input
                value={rule.name}
                className='mt-1 h-7 font-mono text-xs'
                onChange={(e) => {
                  const next = [...validations]
                  next[idx] = { ...next[idx], name: e.target.value }
                  onChangeValidations(next)
                }}
              />
            </div>
            <div className='sm:col-span-4'>
              <Label className='text-[11px]'>{t('meta.ruleExpr')}</Label>
              <Input
                value={rule.expression}
                className='mt-1 h-7 font-mono text-xs'
                onChange={(e) => {
                  const next = [...validations]
                  next[idx] = { ...next[idx], expression: e.target.value }
                  onChangeValidations(next)
                }}
              />
            </div>
            <div className='sm:col-span-4'>
              <Label className='text-[11px]'>{t('meta.ruleMsg')}</Label>
              <Input
                value={rule.message}
                className='mt-1 h-7 text-xs'
                onChange={(e) => {
                  const next = [...validations]
                  next[idx] = { ...next[idx], message: e.target.value }
                  onChangeValidations(next)
                }}
              />
            </div>
            <div className='flex items-end justify-end sm:col-span-1'>
              <Button
                size='icon'
                variant='ghost'
                className='h-7 w-7 text-destructive'
                aria-label={t('common.delete')}
                onClick={() =>
                  onChangeValidations(validations.filter((_, i) => i !== idx))
                }
              >
                <Trash2 className='h-3.5 w-3.5' />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </fieldset>
  )
}

interface ModelDdlTabProps {
  draft: ModelDef
  ddl?: string
  isLoading: boolean
  isFetching: boolean
  error: Error | null
  onRetry: () => void
}

export function ModelDdlTab({
  draft,
  ddl,
  isLoading,
  isFetching,
  error,
  onRetry,
}: ModelDdlTabProps) {
  const { t } = useI18n()

  return (
    <div className='space-y-2'>
      <div className='flex items-center justify-between'>
        <div className='flex items-center gap-1.5 text-xs text-muted-foreground'>
          <Code2 className='h-4 w-4' />
          <span className='font-mono'>
            dyn_t_{draft.name || 'model'} · API: /api/v1/dyn/
            {draft.name || 'model'}
          </span>
        </div>
        <Button
          size='sm'
          variant='outline'
          className='h-7 text-xs'
          disabled={!ddl}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(ddl || '')
              toast.success(t('common.copied'))
            } catch {
              toast.error(t('common.copyFailed'))
            }
          }}
        >
          <Copy className='me-1 h-3.5 w-3.5' />
          {t('meta.copySql')}
        </Button>
      </div>
      <QueryState
        isLoading={isLoading}
        isFetching={isFetching}
        error={error}
        isEmpty={!ddl}
        emptyText={t('common.noData')}
        onRetry={onRetry}
        skeleton={<Skeleton className='h-40 w-full' />}
      >
        <pre className='max-h-72 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs'>
          {ddl}
        </pre>
      </QueryState>
    </div>
  )
}
