import { useMemo } from 'react'
import { useI18n } from '@/i18n'
import {
  AlertCircle,
  Brain,
  Eye,
  RefreshCw,
  RotateCcw,
  Search,
  Wrench,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { DetailDrawer } from '@/components/workspace/detail-drawer'
import {
  formatContextWindow,
  type AgentModelProvider,
  type DiscoveredModel,
} from './model-settings-types'

interface DiscoverModelsDrawerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  provider: AgentModelProvider | null
  discoveredModels: DiscoveredModel[]
  discoveredBaseUrl: string
  search: string
  onSearchChange: (val: string) => void
  onlyRecommended: boolean
  onOnlyRecommendedChange: (val: boolean) => void
  selectedIds: string[]
  onToggleSelect: (id: string, checked: boolean) => void
  isDiscovering: boolean
  discoverError: Error | null
  onRefetch: () => void
  isImporting: boolean
  onImport: () => void
}

export function DiscoverModelsDrawer({
  open,
  onOpenChange,
  provider,
  discoveredModels,
  discoveredBaseUrl,
  search,
  onSearchChange,
  onlyRecommended,
  onOnlyRecommendedChange,
  selectedIds,
  onToggleSelect,
  isDiscovering,
  discoverError,
  onRefetch,
  isImporting,
  onImport,
}: DiscoverModelsDrawerProps) {
  const { t } = useI18n()

  const filteredModels = useMemo(
    () =>
      discoveredModels.filter((dm) => {
        if (onlyRecommended && !dm.recommended) return false
        const kw = search.trim().toLowerCase()
        if (!kw) return true
        return dm.id.toLowerCase().includes(kw)
      }),
    [discoveredModels, onlyRecommended, search]
  )

  return (
    <DetailDrawer
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && isImporting) return
        onOpenChange(nextOpen)
      }}
      className='sm:max-w-2xl'
      title={t('aiModels.discoverDrawerTitle', {
        name: provider?.name ?? '',
      })}
      description={t('aiModels.discoverDrawerDesc')}
      footer={
        <>
          <span className='me-auto text-xs text-muted-foreground tabular-nums'>
            {t('aiModels.selectedImportCount', { count: selectedIds.length })}
          </span>
          <Button
            type='button'
            variant='outline'
            onClick={() => onOpenChange(false)}
            disabled={isImporting}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type='button'
            loading={isImporting}
            disabled={selectedIds.length === 0}
            onClick={onImport}
          >
            {t('aiModels.importSelectedBtn')}
          </Button>
        </>
      }
    >
      <div className='space-y-3'>
        <div className='flex flex-wrap items-center gap-2'>
          <div className='relative min-w-0 flex-1'>
            <Search className='pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground' />
            <Input
              value={search}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={t('aiModels.searchModelPlaceholder')}
              aria-label={t('aiModels.searchModelPlaceholder')}
              className='h-8 pl-8 font-mono text-xs'
            />
          </div>
          <label className='flex items-center gap-1.5 text-xs text-muted-foreground'>
            <Checkbox
              checked={onlyRecommended}
              onCheckedChange={(v) => onOnlyRecommendedChange(v === true)}
            />
            {t('aiModels.onlyRecommendedLabel')}
          </label>
          <Button
            type='button'
            size='sm'
            variant='outline'
            className='h-8 text-xs'
            loading={isDiscovering}
            disabled={!provider}
            onClick={onRefetch}
          >
            {!isDiscovering && <RefreshCw className='size-3.5' />}
            {t('aiModels.refetchBtn')}
          </Button>
        </div>

        {discoveredBaseUrl && (
          <p className='text-[11px] text-muted-foreground'>
            {t('aiModels.probeAddressLabel')}
            <code className='font-mono'>{discoveredBaseUrl}/models</code>
          </p>
        )}

        {isDiscovering ? (
          <div className='space-y-2 py-2' aria-busy='true'>
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className='flex items-center gap-3 rounded-lg border border-border px-3 py-2.5'
              >
                <Skeleton className='size-4 rounded-sm' />
                <div className='flex-1 space-y-1.5'>
                  <Skeleton className='h-3.5 w-48' />
                  <Skeleton className='h-3 w-72' />
                </div>
              </div>
            ))}
          </div>
        ) : discoverError ? (
          <div className='flex flex-col items-center justify-center gap-2.5 rounded-lg border border-destructive/30 bg-destructive/5 px-4 py-8 text-center'>
            <AlertCircle className='size-5 text-destructive' />
            <p className='text-xs text-destructive'>
              {discoverError.message || t('aiModels.discoverErrorFallback')}
            </p>
            {provider && (
              <Button
                type='button'
                size='sm'
                variant='outline'
                onClick={onRefetch}
              >
                <RefreshCw className='size-3.5' />
                {t('aiModels.retryDiscoverBtn')}
              </Button>
            )}
          </div>
        ) : filteredModels.length === 0 ? (
          <div className='flex flex-col items-center justify-center gap-2.5 rounded-lg border border-dashed border-border px-4 py-10 text-center'>
            <p className='text-xs text-muted-foreground'>
              {discoveredModels.length === 0
                ? t('aiModels.discoverEmptyNone')
                : t('aiModels.discoverEmptyFiltered')}
            </p>
            {(search.trim() || onlyRecommended) &&
              discoveredModels.length > 0 && (
                <Button
                  type='button'
                  size='sm'
                  variant='outline'
                  onClick={() => {
                    onSearchChange('')
                    onOnlyRecommendedChange(false)
                  }}
                >
                  <RotateCcw className='size-3.5' />
                  {t('aiModels.showAllModelsBtn', {
                    count: discoveredModels.length,
                  })}
                </Button>
              )}
          </div>
        ) : (
          <div className='space-y-1.5'>
            {filteredModels.map((dm) => {
              const alreadyExists = (provider?.models ?? []).some(
                (m) => m.model === dm.id
              )
              const checked = selectedIds.includes(dm.id)
              return (
                <label
                  key={dm.id}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs transition-colors',
                    alreadyExists
                      ? 'cursor-not-allowed border-border/60 bg-muted/35 opacity-60'
                      : checked
                        ? 'border-primary/40 bg-sidebar-active/60'
                        : 'border-border hover:bg-muted/40'
                  )}
                >
                  <div className='flex min-w-0 items-center gap-2.5'>
                    <Checkbox
                      disabled={alreadyExists}
                      checked={checked}
                      onCheckedChange={(val) =>
                        onToggleSelect(dm.id, val === true)
                      }
                    />
                    <div className='min-w-0 space-y-0.5'>
                      <div className='truncate font-mono font-medium text-foreground'>
                        {dm.id}
                      </div>
                      <div className='flex flex-wrap items-center gap-1'>
                        <Badge
                          variant='outline'
                          className='font-mono text-[10px] tabular-nums'
                        >
                          {dm.context_window > 0
                            ? `${t('aiModels.contextSummaryInput', {
                                input: formatContextWindow(
                                  dm.max_input_tokens || dm.context_window
                                ),
                              })}${
                                dm.max_completion_tokens || dm.max_tokens
                                  ? t('aiModels.contextSummaryOutput', {
                                      output: formatContextWindow(
                                        dm.max_completion_tokens ||
                                          dm.max_tokens ||
                                          0
                                      ),
                                    })
                                  : ''
                              }`
                            : t('aiModels.contextUnknown')}
                        </Badge>
                        {dm.supports_vision && (
                          <Badge
                            variant='secondary'
                            className='gap-0.5 text-[10px]'
                          >
                            <Eye className='size-2.5' />
                            {t('aiModels.capVisionShort')}
                          </Badge>
                        )}
                        {dm.supports_reasoning && (
                          <Badge
                            variant='secondary'
                            className='gap-0.5 text-[10px]'
                          >
                            <Brain className='size-2.5' />
                            {t('aiModels.capReasoningShort')}
                          </Badge>
                        )}
                        {dm.supports_tools && (
                          <Badge
                            variant='secondary'
                            className='gap-0.5 text-[10px]'
                          >
                            <Wrench className='size-2.5' />
                            {t('aiModels.capToolsShort')}
                          </Badge>
                        )}
                        <span className='text-[10px] text-muted-foreground'>
                          {dm.probe_source === 'metadata'
                            ? t('aiModels.probeSourceMetadata')
                            : dm.probe_source === 'models_dev'
                              ? `models.dev${dm.matched_model_id ? ` (${dm.matched_model_id})` : ''}`
                              : t('aiModels.probeSourceUnknown')}
                        </span>
                      </div>
                    </div>
                  </div>
                  {alreadyExists && (
                    <Badge
                      variant='secondary'
                      className='shrink-0 text-[10px]'
                    >
                      {t('aiModels.alreadyAddedBadge')}
                    </Badge>
                  )}
                </label>
              )
            })}
          </div>
        )}
      </div>
    </DetailDrawer>
  )
}
