import { useI18n } from '@/i18n'
import { Edit, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Can } from '@/components/can'
import { QueryState } from '@/components/query-state'
import type { Position } from './org-types'

interface OrgPositionsTabProps {
  positions: Position[]
  isLoading: boolean
  isFetching: boolean
  error: Error | null
  onRetry: () => void
  canCreate: boolean
  onCreate: () => void
  onEdit: (pos: Position) => void
  onDelete: (pos: Position) => void
}

export function OrgPositionsTab({
  positions,
  isLoading,
  isFetching,
  error,
  onRetry,
  canCreate,
  onCreate,
  onEdit,
  onDelete,
}: OrgPositionsTabProps) {
  const { t } = useI18n()

  return (
    <Card className='flex min-h-0 flex-1 flex-col overflow-hidden'>
      <CardHeader className='flex shrink-0 flex-row items-center justify-between'>
        <CardTitle className='text-base'>{t('orgs.tabPositions')}</CardTitle>
        <Can perm='ui:orgs:manage_positions'>
          <Can perm='api:org.position.create'>
            <Button size='sm' onClick={onCreate}>
              <Plus className='mr-1 h-4 w-4' /> {t('orgs.createPos')}
            </Button>
          </Can>
        </Can>
      </CardHeader>
      <CardContent className='min-h-0 flex-1 overflow-y-auto overscroll-contain'>
        <QueryState
          isLoading={isLoading}
          isFetching={isFetching}
          error={error}
          isEmpty={positions.length === 0}
          emptyText={t('orgs.emptyPositions')}
          emptyAction={
            canCreate ? (
              <Button type='button' size='sm' onClick={onCreate}>
                <Plus className='size-3.5' />
                {t('orgs.createPos')}
              </Button>
            ) : undefined
          }
          onRetry={onRetry}
          skeleton={
            <div className='grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3'>
              <Skeleton className='h-20 w-full' />
              <Skeleton className='h-20 w-full' />
              <Skeleton className='h-20 w-full' />
            </div>
          }
        >
          <div className='grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3'>
            {positions.map((p) => (
              <div
                key={p.id}
                className='flex items-start justify-between gap-2 rounded-md border border-border p-3 text-sm'
              >
                <div className='min-w-0'>
                  <div className='truncate font-medium'>
                    {p.name}{' '}
                    <span className='font-mono text-xs text-muted-foreground'>
                      ({p.code})
                    </span>
                  </div>
                  <div className='mt-1 line-clamp-2 text-xs text-muted-foreground'>
                    {p.description || '-'}
                  </div>
                </div>
                <Can perm='ui:orgs:manage_positions'>
                  <div className='flex shrink-0 gap-1'>
                    <Can perm='api:org.position.update'>
                      <Button
                        size='icon'
                        variant='ghost'
                        className='size-8'
                        aria-label={t('orgs.editPos')}
                        onClick={() => onEdit(p)}
                      >
                        <Edit className='h-3.5 w-3.5' />
                      </Button>
                    </Can>
                    <Can perm='api:org.position.delete'>
                      <Button
                        size='icon'
                        variant='ghost'
                        className='size-8'
                        aria-label={t('orgs.deletePosition')}
                        onClick={() => onDelete(p)}
                      >
                        <Trash2 className='h-3.5 w-3.5 text-destructive' />
                      </Button>
                    </Can>
                  </div>
                </Can>
              </div>
            ))}
          </div>
        </QueryState>
      </CardContent>
    </Card>
  )
}
