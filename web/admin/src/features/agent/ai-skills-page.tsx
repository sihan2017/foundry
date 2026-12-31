import { useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useI18n } from '@/i18n'
import { BookOpen, FileCode2, Pencil, Plus, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { useAuthStore } from '@/stores/auth-store'
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api-client'
import { formatDateTime } from '@/lib/format-date'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Textarea } from '@/components/ui/textarea'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Header } from '@/components/layout/header'
import { Main } from '@/components/layout/main'
import { QueryState } from '@/components/query-state'
import { StatusBadge } from '@/components/status-badge'
import { TopBarActions } from '@/components/top-bar-actions'
import { DetailDrawer, PageHeader, RowActions } from '@/components/workspace'
import { errorMessage, type AISkill } from './ai-config-types'

interface SkillFormState {
  code: string
  name: string
  description: string
  content_md: string
  enabled: boolean
}

const emptySkillForm = (): SkillFormState => ({
  code: '',
  name: '',
  description: '',
  content_md: '',
  enabled: true,
})

export function AISkillsPage() {
  const { t } = useI18n()
  const qc = useQueryClient()
  const canWrite = useAuthStore((s) =>
    s.auth.hasPermission('agent:ai_skill:write')
  )

  const [drawerOpen, setDrawerOpen] = useState(false)
  const [editing, setEditing] = useState<AISkill | null>(null)
  const [deleting, setDeleting] = useState<AISkill | null>(null)
  const [form, setForm] = useState<SkillFormState>(emptySkillForm)

  const skillsQuery = useQuery({
    queryKey: ['ai-config', 'skills'],
    queryFn: () => apiGet<AISkill[]>('/api/v1/ai/skills'),
  })

  const openCreate = () => {
    setEditing(null)
    setForm(emptySkillForm())
    setDrawerOpen(true)
  }

  const openEdit = (skill: AISkill) => {
    setEditing(skill)
    setForm({
      code: skill.code,
      name: skill.name,
      description: skill.description,
      content_md: skill.content_md,
      enabled: skill.enabled,
    })
    setDrawerOpen(true)
  }

  const saveMut = useMutation({
    mutationFn: (payload: SkillFormState) =>
      editing
        ? apiPut<AISkill>(`/api/v1/ai/skills/${editing.id}`, payload)
        : apiPost<AISkill>('/api/v1/ai/skills', payload),
    onSuccess: () => {
      toast.success(t('common.saved'))
      void qc.invalidateQueries({ queryKey: ['ai-config', 'skills'] })
      setDrawerOpen(false)
      setEditing(null)
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const deleteMut = useMutation({
    mutationFn: (id: string) => apiDelete<void>(`/api/v1/ai/skills/${id}`),
    onSuccess: () => {
      toast.success(t('common.deleted'))
      setDeleting(null)
      void qc.invalidateQueries({ queryKey: ['ai-config', 'skills'] })
    },
    onError: (err) => toast.error(errorMessage(err, t('aiConfig.saveFailed'))),
  })

  const handleSave = () => {
    if (!form.name.trim()) {
      toast.error(t('aiConfig.nameRequired'))
      return
    }
    if (!editing && !/^[a-z][a-z0-9_-]{1,63}$/.test(form.code.trim())) {
      toast.error(t('aiConfig.codeInvalid'))
      return
    }
    saveMut.mutate({ ...form, code: form.code.trim(), name: form.name.trim() })
  }

  return (
    <>
      <Header fixed>
        <TopBarActions />
      </Header>
      <Main className='space-y-3'>
        <PageHeader
          title={t('aiConfig.skillsTitle')}
          description={t('aiConfig.skillsDesc')}
          actions={
            canWrite ? (
              <Button size='sm' onClick={openCreate}>
                <Plus className='size-4' />
                {t('aiConfig.createSkill')}
              </Button>
            ) : undefined
          }
        />

        <QueryState
          isLoading={skillsQuery.isLoading}
          isFetching={skillsQuery.isFetching}
          error={skillsQuery.isError ? skillsQuery.error : null}
          onRetry={() => void skillsQuery.refetch()}
          isEmpty={(skillsQuery.data ?? []).length === 0}
          emptyText={t('aiConfig.emptySkills')}
          emptyDescription={t('aiConfig.emptySkillsDesc')}
          emptyAction={
            canWrite ? (
              <Button size='sm' variant='outline' onClick={openCreate}>
                <Plus className='size-4' />
                {t('aiConfig.createSkill')}
              </Button>
            ) : undefined
          }
        >
          <div className='overflow-hidden rounded-lg border border-border bg-card shadow-card'>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t('aiConfig.name')}</TableHead>
                  <TableHead>{t('aiConfig.code')}</TableHead>
                  <TableHead>{t('aiConfig.contentPreview')}</TableHead>
                  <TableHead>{t('aiConfig.enabled')}</TableHead>
                  <TableHead>{t('common.updatedAt')}</TableHead>
                  <TableHead className='text-end'>
                    {t('common.actions')}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(skillsQuery.data ?? []).map((s) => (
                  <TableRow key={s.id}>
                    <TableCell>
                      <div className='flex items-center gap-2 font-medium'>
                        <BookOpen className='size-4 text-muted-foreground' />
                        <span>{s.name}</span>
                      </div>
                      {s.description ? (
                        <p className='mt-0.5 line-clamp-1 max-w-xs text-xs text-muted-foreground'>
                          {s.description}
                        </p>
                      ) : null}
                    </TableCell>
                    <TableCell className='font-mono text-xs'>
                      {s.code}
                    </TableCell>
                    <TableCell className='max-w-sm'>
                      <p className='truncate font-mono text-xs text-muted-foreground'>
                        {s.content_md || '—'}
                      </p>
                    </TableCell>
                    <TableCell>
                      <StatusBadge
                        status={s.enabled ? 'enabled' : 'disabled'}
                        label={
                          s.enabled
                            ? t('aiConfig.enabledShort')
                            : t('aiConfig.disabledShort')
                        }
                      />
                    </TableCell>
                    <TableCell className='text-xs text-muted-foreground'>
                      {s.updated_at ? formatDateTime(s.updated_at) : '—'}
                    </TableCell>
                    <TableCell>
                      <div className='flex justify-end'>
                        {canWrite ? (
                          <RowActions
                            items={[
                              {
                                key: 'edit',
                                label: t('common.edit'),
                                icon: <Pencil />,
                                onSelect: () => openEdit(s),
                              },
                              {
                                key: 'delete',
                                label: t('common.delete'),
                                icon: <Trash2 />,
                                destructive: true,
                                onSelect: () => setDeleting(s),
                              },
                            ]}
                          />
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </QueryState>
      </Main>

      <DetailDrawer
        open={drawerOpen}
        onOpenChange={(open) => {
          setDrawerOpen(open)
          if (!open) setEditing(null)
        }}
        className='sm:max-w-2xl'
        title={editing ? t('aiConfig.editSkill') : t('aiConfig.createSkill')}
        description={t('aiConfig.skillDrawerDesc')}
        footer={
          <>
            <Button variant='outline' onClick={() => setDrawerOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button loading={saveMut.isPending} onClick={handleSave}>
              {t('common.save')}
            </Button>
          </>
        }
      >
        <div className='space-y-4'>
          <div className='grid gap-3 sm:grid-cols-2'>
            <div className='space-y-1.5'>
              <Label htmlFor='skill-code'>{t('aiConfig.code')}</Label>
              <Input
                id='skill-code'
                value={form.code}
                disabled={!!editing}
                placeholder='incident_response'
                onChange={(e) => setForm({ ...form, code: e.target.value })}
              />
            </div>
            <div className='space-y-1.5'>
              <Label htmlFor='skill-name'>{t('aiConfig.name')}</Label>
              <Input
                id='skill-name'
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
          </div>
          <div className='space-y-1.5'>
            <Label htmlFor='skill-desc'>{t('aiConfig.description')}</Label>
            <Input
              id='skill-desc'
              value={form.description}
              onChange={(e) =>
                setForm({ ...form, description: e.target.value })
              }
            />
          </div>
          <div className='space-y-1.5'>
            <div className='flex items-center justify-between'>
              <Label htmlFor='skill-md' className='flex items-center gap-1.5'>
                <FileCode2 className='size-3.5' />
                {t('aiConfig.contentMd')}
              </Label>
              <span className='text-xs text-muted-foreground'>Markdown</span>
            </div>
            <Textarea
              id='skill-md'
              rows={18}
              spellCheck={false}
              placeholder={t('aiConfig.markdownPlaceholder')}
              className='bg-muted/30 font-mono text-xs leading-relaxed'
              value={form.content_md}
              onChange={(e) => setForm({ ...form, content_md: e.target.value })}
            />
          </div>
          <div className='flex items-center justify-between rounded-md border border-border px-3 py-2.5'>
            <Label htmlFor='skill-enabled'>{t('aiConfig.enabled')}</Label>
            <Switch
              id='skill-enabled'
              checked={form.enabled}
              onCheckedChange={(v) => setForm({ ...form, enabled: v })}
            />
          </div>
        </div>
      </DetailDrawer>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        destructive
        title={t('aiConfig.deleteSkillTitle')}
        desc={t('aiConfig.deleteSkillDesc', { name: deleting?.name ?? '' })}
        cancelBtnText={t('common.cancel')}
        confirmText={t('common.delete')}
        isLoading={deleteMut.isPending}
        handleConfirm={() => {
          if (deleting) deleteMut.mutate(deleting.id)
        }}
      />
    </>
  )
}
