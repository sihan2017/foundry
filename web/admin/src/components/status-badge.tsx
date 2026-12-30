import { useI18n } from '@/i18n'
import { cn } from '@/lib/utils'
import { Badge, type badgeVariants } from '@/components/ui/badge'
import { type VariantProps } from 'class-variance-authority'

type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>['variant']>

const statusVariantMap: Record<string, BadgeVariant> = {
  active: 'success',
  enabled: 'success',
  completed: 'success',
  success: 'success',
  pending: 'warning',
  pending_approval: 'warning',
  warning: 'warning',
  expired: 'warning',
  retryable: 'warning',
  scheduled: 'info',
  running: 'info',
  available: 'info',
  disabled: 'destructive',
  failed: 'destructive',
  revoked: 'destructive',
  discarded: 'destructive',
  cancelled: 'secondary',
}

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: string
  label?: string
  className?: string
}) {
  const { t } = useI18n()
  const normalized = status.toLowerCase()
  const variant = statusVariantMap[normalized] ?? 'secondary'

  return (
    <Badge variant={variant} className={cn('gap-1.5', className)}>
      <span
        aria-hidden='true'
        className='size-1.5 shrink-0 rounded-full bg-current'
      />
      {label ?? t(`common.statusValues.${normalized}`)}
    </Badge>
  )
}
