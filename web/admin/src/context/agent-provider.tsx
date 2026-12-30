import { createContext, useCallback, useContext, useState } from 'react'

export interface PendingAgentRequest {
  prompt: string
  newSession?: boolean
}

interface AgentCopilotContextValue {
  open: boolean
  setOpen: (open: boolean) => void
  pendingRequest: PendingAgentRequest | null
  askAgent: (prompt?: string, opts?: { newSession?: boolean }) => void
  askAgentInPage: (prompt: string) => void
  consumePendingRequest: () => void
}

const AgentCopilotContext = createContext<AgentCopilotContextValue | null>(null)

export function AgentCopilotProvider({
  children,
}: {
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pendingRequest, setPendingRequest] =
    useState<PendingAgentRequest | null>(null)

  const askAgent = useCallback(
    (prompt?: string, opts?: { newSession?: boolean }) => {
      if (prompt && prompt.trim()) {
        setPendingRequest({
          prompt: prompt.trim(),
          newSession: opts?.newSession,
        })
      }
      setOpen(true)
    },
    []
  )

  const askAgentInPage = useCallback((prompt: string) => {
    const trimmed = prompt.trim()
    if (trimmed) {
      setPendingRequest({ prompt: trimmed, newSession: true })
    }
    setOpen(false)
  }, [])

  const consumePendingRequest = useCallback(() => {
    setPendingRequest(null)
  }, [])

  return (
    <AgentCopilotContext
      value={{
        open,
        setOpen,
        pendingRequest,
        askAgent,
        askAgentInPage,
        consumePendingRequest,
      }}
    >
      {children}
    </AgentCopilotContext>
  )
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAgentCopilot() {
  const ctx = useContext(AgentCopilotContext)
  if (!ctx) {
    return {
      open: false,
      setOpen: () => {},
      pendingRequest: null,
      askAgent: () => {},
      askAgentInPage: () => {},
      consumePendingRequest: () => {},
    }
  }
  return ctx
}
