import { useI18n } from '@/i18n'
import { Sparkles } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useAgentCopilot } from '@/context/agent-provider'
import { Button } from '@/components/ui/button'
import { Search } from '@/components/search'

export function TopBarActions() {
  const { t } = useI18n()
  const { open: agentOpen, setOpen: setAgentOpen, askAgent } = useAgentCopilot()

  return (
    <div className='ms-auto flex shrink-0 items-center gap-2'>
      <Search />
      <Button
        type='button'
        variant={agentOpen ? 'default' : 'outline'}
        size='sm'
        aria-pressed={agentOpen}
        className={cn(
          'h-8 gap-1.5 text-xs',
          !agentOpen &&
            'border-primary/25 bg-primary/5 text-primary hover:bg-primary/10 hover:text-primary'
        )}
        onClick={() => (agentOpen ? setAgentOpen(false) : askAgent())}
      >
        <Sparkles className='size-3.5' aria-hidden='true' />
        <span>{t('nav.agentCopilot')}</span>
      </Button>
    </div>
  )
}
