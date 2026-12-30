import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { AgentCopilotProvider } from '@/context/agent-provider'
import { AgentCopilotPanel } from './agent-copilot'

const apiGetMock = vi.fn()
const apiPostMock = vi.fn()
const apiPatchMock = vi.fn()
const apiDeleteMock = vi.fn()
const apiPostStreamMock = vi.fn()
const apiGetStreamMock = vi.fn()

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    useLocation: () => '/',
    Link: ({
      children,
      to,
      ...rest
    }: {
      children: React.ReactNode
      to: string
    }) => (
      <a href={to} {...rest}>
        {children}
      </a>
    ),
  }
})

vi.mock('@/lib/api-client', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/api-client')>()
  return {
    ...actual,
    apiGet: (...args: unknown[]) => apiGetMock(...args),
    apiPost: (...args: unknown[]) => apiPostMock(...args),
    apiPatch: (...args: unknown[]) => apiPatchMock(...args),
    apiDelete: (...args: unknown[]) => apiDeleteMock(...args),
    apiPostStream: (...args: unknown[]) => apiPostStreamMock(...args),
    apiGetStream: (...args: unknown[]) => apiGetStreamMock(...args),
  }
})

function renderPanel() {
  const qc = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return render(
    <QueryClientProvider client={qc}>
      <AgentCopilotProvider>
        <AgentCopilotPanel embedded />
      </AgentCopilotProvider>
    </QueryClientProvider>
  )
}

describe('AgentCopilotPanel', () => {
  beforeEach(() => {
    window.localStorage.removeItem('foundry_agent_active_session')
    apiGetMock.mockReset()
    apiPostMock.mockReset()
    apiPatchMock.mockReset()
    apiDeleteMock.mockReset()
    apiPostStreamMock.mockReset()
    apiGetStreamMock.mockReset()
    apiGetMock.mockImplementation((url: string) => {
      if (url === '/api/v1/agent/sessions') {
        return Promise.resolve([])
      }
      return Promise.resolve({
      provider: 'openai_compatible',
      model: 'deepseek-chat',
      llm_configured: true,
      engine: 'cloudwego/eino',
      active_model: {
        id: 'm-1',
        code: 'primary',
        name: '主力模型',
        provider: 'openai_compatible',
        model: 'deepseek-chat',
        is_default: true,
        priority: 10,
        context_window: 128000,
        supports_vision: false,
        supports_tools: true,
        supports_reasoning: false,
      },
      models: [
        {
          id: 'm-1',
          code: 'primary',
          name: '主力模型',
          provider: 'openai_compatible',
          model: 'deepseek-chat',
          is_default: true,
          priority: 10,
          context_window: 128000,
          supports_vision: false,
          supports_tools: true,
          supports_reasoning: false,
        },
        {
          id: 'm-2',
          code: 'backup-vl',
          name: '视觉备用',
          provider: 'openai',
          model: 'gpt-4o',
          is_default: false,
          priority: 20,
          context_window: 128000,
          supports_vision: true,
          supports_tools: true,
          supports_reasoning: false,
        },
      ],
      fallback_count: 1,
      tools: [
        {
          name: 'get_org_overview',
          title: '查询集团组织与人员概览',
          description: 'Overview stats',
          risk_level: 'read',
        },
        {
          name: 'create_dyn_record',
          title: '新增业务台账记录',
          description: 'Create record',
          risk_level: 'confirm',
        },
      ],
      })
    })
  })

  it('shows active model, fallback badge, tool trace, and confirms a pending write action', async () => {
    apiPostStreamMock.mockImplementationOnce(
      async (
        _url: string,
        _body: unknown,
        onEvent: (ev: Record<string, unknown>) => void
      ) => {
        onEvent({
          type: 'meta',
          session_id: 'sess-1',
          model: '视觉备用 (gpt-4o)',
          fallback_used: true,
        })
        onEvent({
          type: 'reasoning',
          delta: '先校验客户参数并准备待确认操作。',
        })
        onEvent({
          type: 'plan_update',
          plan: [
            { id: '1', title: '校验客户字段并生成确认单', status: 'done' },
          ],
        })
        onEvent({
          type: 'tool_end',
          tool_call: {
            tool_name: 'create_dyn_record',
            tool_title: '新增业务台账记录',
            status: 'pending_approval',
            summary: '等待人工确认',
          },
        })
        onEvent({
          type: 'pending_action',
          pending_action: {
            id: 'act-1',
            tool_name: 'create_dyn_record',
            title: '新增业务台账记录',
            description: '确认后落库',
            arguments: { model: 'customer', data: { name: '测试客户' } },
            status: 'pending',
          },
        })
        onEvent({
          type: 'content',
          delta: '已准备新增客户记录，请确认。',
        })
        onEvent({
          type: 'done',
          result: {
            session_id: 'sess-1',
            reply: '已准备新增客户记录，请确认。',
            engine_mode: 'llm_routed',
            active_model: '视觉备用 (gpt-4o)',
            active_model_id: 'm-2',
            fallback_used: true,
            tool_calls: [
              {
                tool_name: 'create_dyn_record',
                tool_title: '新增业务台账记录',
                status: 'pending_approval',
                summary: '等待人工确认',
              },
            ],
            pending_actions: [
              {
                id: 'act-1',
                tool_name: 'create_dyn_record',
                title: '新增业务台账记录',
                description: '确认后落库',
                arguments: { model: 'customer', data: { name: '测试客户' } },
                status: 'pending',
              },
            ],
          },
        })
      }
    )
    apiPostMock.mockResolvedValueOnce({
      message: '已确认并执行完成',
      action: {
        id: 'act-1',
        tool_name: 'create_dyn_record',
        title: '新增业务台账记录',
        description: '确认后落库',
        arguments: { model: 'customer', data: { name: '测试客户' } },
        status: 'approved',
        result: '已在台账「customer」成功创建记录。',
      },
    })

    const screen = await renderPanel()

    await expect
      .element(screen.getByText(/已挂载 2 个受控工具/))
      .toBeInTheDocument()

    await screen
      .getByRole('button', {
        name: '汇总集团组织层级与 10,000 名员工分布情况',
      })
      .click()

    await expect
      .element(screen.getByText('已准备新增客户记录，请确认。'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('视觉备用 (gpt-4o)'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('已自动切换备用模型'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('校验客户字段并生成确认单'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('待人工确认'))
      .toBeInTheDocument()

    // Fullscreen toggle works
    await screen.getByRole('button', { name: '全屏对话' }).click()
    await expect
      .element(screen.getByRole('button', { name: '退出全屏' }))
      .toBeInTheDocument()
    await screen.getByRole('button', { name: '退出全屏' }).click()

    await screen.getByRole('button', { name: '确认执行' }).click()

    expect(apiPostMock).toHaveBeenLastCalledWith(
      '/api/v1/agent/actions/act-1/confirm'
    )
    await expect.element(screen.getByText('已确认执行')).toBeInTheDocument()
    await expect
      .element(screen.getByText('已在台账「customer」成功创建记录。'))
      .toBeInTheDocument()
  })
})
