import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { Button } from '@/components/ui/button'
import { CommandDialog } from '@/components/ui/command'
import { QueryState } from '@/components/query-state'
import { DataTableShell } from './data-table-shell'
import { DetailDrawer } from './detail-drawer'
import { MetricCard } from './metric-card'
import { RowActions } from './row-actions'

describe('Workspace primitives', () => {
  it('renders up to two inline row actions and folds overflow and destructive actions into More menu', async () => {
    const onDetail = vi.fn()
    const onEdit = vi.fn()
    const onTransfer = vi.fn()
    const onDisable = vi.fn()

    const screen = await render(
      <RowActions
        items={[
          { key: 'detail', label: '查看', emphasis: true, onSelect: onDetail },
          { key: 'edit', label: '编辑', onSelect: onEdit },
          { key: 'transfer', label: '调动', onSelect: onTransfer },
          {
            key: 'disable',
            label: '停用',
            destructive: true,
            onSelect: onDisable,
          },
        ]}
      />
    )

    await screen.getByRole('button', { name: '查看' }).click()
    expect(onDetail).toHaveBeenCalledTimes(1)

    await screen.getByRole('button', { name: '编辑' }).click()
    expect(onEdit).toHaveBeenCalledTimes(1)

    // Overflow & destructive actions live inside the More menu
    await expect
      .element(screen.getByRole('button', { name: '调动' }))
      .not.toBeInTheDocument()

    await screen.getByRole('button', { name: '更多操作' }).click()
    await screen.getByRole('menuitem', { name: '停用' }).click()
    expect(onDisable).toHaveBeenCalledTimes(1)
  })

  it('wires pagination callbacks inside DataTableShell', async () => {
    const onPageChange = vi.fn()

    const screen = await render(
      <DataTableShell
        toolbar={<div>筛选区</div>}
        pagination={{
          page: 1,
          pageSize: 20,
          total: 45,
          onPageChange,
        }}
      >
        <table>
          <tbody>
            <tr>
              <td>Row 1</td>
            </tr>
          </tbody>
        </table>
      </DataTableShell>
    )

    await expect.element(screen.getByText('Row 1')).toBeInTheDocument()
    await expect
      .element(screen.getByRole('button', { name: '上一页' }))
      .toBeDisabled()

    await screen.getByRole('button', { name: '下一页' }).click()
    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('shows isomorphic skeleton on initial load and non-destructive top bar on refetch', async () => {
    const loadingScreen = await render(
      <DataTableShell isLoading skeletonRows={3} skeletonColumns={4}>
        <div>Real Table</div>
      </DataTableShell>
    )

    const loadingShell = loadingScreen.container.querySelector(
      '[data-slot="data-table-shell"]'
    )
    expect(loadingShell?.getAttribute('aria-busy')).toBe('true')
    await expect
      .element(loadingScreen.getByText('Real Table'))
      .not.toBeInTheDocument()
    expect(loadingScreen.container.querySelectorAll('tbody tr').length).toBe(3)

    const refetchScreen = await render(
      <DataTableShell isFetching>
        <div>Real Table</div>
      </DataTableShell>
    )

    const refetchShell = refetchScreen.container.querySelector(
      '[data-slot="data-table-shell"]'
    )
    expect(refetchShell?.getAttribute('aria-busy')).toBe('true')
    expect(refetchShell?.getAttribute('data-fetching')).toBe('true')
    await expect.element(refetchScreen.getByText('Real Table')).toBeVisible()
    await expect
      .element(refetchScreen.getByRole('progressbar'))
      .toBeInTheDocument()
  })

  it('keeps label and sets aria-busy when Button is loading', async () => {
    const onClick = vi.fn()
    const screen = await render(
      <Button loading onClick={onClick}>
        保存配置
      </Button>
    )

    const btn = screen.getByRole('button', { name: '保存配置' })
    await expect.element(btn).toBeDisabled()
    await expect.element(btn).toHaveAttribute('aria-busy', 'true')
    expect(screen.container.querySelector('svg.animate-spin')).not.toBeNull()
  })

  it('supports loading skeleton and explicit statusNote on MetricCard', async () => {
    const loadingScreen = await render(
      <MetricCard
        label='今日请求'
        value='1,280'
        description='较昨日 +4%'
        loading
      />
    )
    const card = loadingScreen.container.querySelector('[data-slot="card"]')
    expect(card?.getAttribute('aria-busy')).toBe('true')
    await expect
      .element(loadingScreen.getByText('1,280'))
      .not.toBeInTheDocument()

    const loadedScreen = await render(
      <MetricCard
        label='今日请求'
        value='1,280'
        statusNote='覆盖 3/4 节点 · 无可比基线'
      />
    )
    await expect
      .element(loadedScreen.getByText('覆盖 3/4 节点 · 无可比基线'))
      .toBeVisible()
  })

  it('isolates scroll chaining inside DetailDrawer body', async () => {
    const screen = await render(
      <DetailDrawer open onOpenChange={() => {}} title='详情'>
        <div>Drawer Content</div>
      </DetailDrawer>
    )

    const body = document.querySelector('[data-slot="detail-drawer-body"]')
    expect(body?.className).toContain('overscroll-contain')
    await expect.element(screen.getByText('Drawer Content')).toBeInTheDocument()
  })

  it('supports custom skeleton, isFetching bar, and emptyAction in QueryState', async () => {
    const onReset = vi.fn()
    const loadingScreen = await render(
      <QueryState isLoading skeleton={<div data-testid='custom-skel' />} />
    )
    expect(
      loadingScreen.container.querySelector('[data-testid="custom-skel"]')
    ).not.toBeNull()
    expect(
      loadingScreen.container
        .querySelector('[role="status"]')
        ?.getAttribute('aria-busy')
    ).toBe('true')

    const fetchingScreen = await render(
      <QueryState isFetching>
        <div>Loaded Content</div>
      </QueryState>
    )
    await expect
      .element(fetchingScreen.getByText('Loaded Content'))
      .toBeVisible()
    await expect
      .element(fetchingScreen.getByRole('progressbar'))
      .toBeInTheDocument()

    const emptyScreen = await render(
      <QueryState
        isEmpty
        emptyText='无匹配记录'
        emptyAction={
          <Button type='button' size='sm' onClick={onReset}>
            重置筛选
          </Button>
        }
      />
    )
    await emptyScreen.getByRole('button', { name: '重置筛选' }).click()
    expect(onReset).toHaveBeenCalledTimes(1)
  })

  it('opens CommandDialog instantly (0ms) with data-instant', async () => {
    await render(
      <CommandDialog open onOpenChange={() => {}}>
        <div>Quick Jump</div>
      </CommandDialog>
    )
    const content = document.querySelector('[data-slot="dialog-content"]')
    expect(content?.getAttribute('data-instant')).toBe('true')
    expect(content?.className).toContain('duration-0')
  })
})
