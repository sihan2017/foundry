import { describe, expect, it, vi } from 'vitest'
import { render } from 'vitest-browser-react'
import { SignIn } from './index'

vi.mock('@tanstack/react-router', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@tanstack/react-router')>()
  return {
    ...actual,
    useSearch: () => ({}),
  }
})

vi.mock('@/components/language-switch', () => ({
  LanguageSwitch: () => null,
}))
vi.mock('@/components/theme-switch', () => ({
  ThemeSwitch: () => null,
}))
vi.mock('./components/user-auth-form', () => ({
  UserAuthForm: () => <form aria-label='mock sign-in form' />,
}))

describe('SignIn layout', () => {
  it('renders the enterprise split-screen brand panel and sign-in form', async () => {
    const screen = await render(<SignIn />)

    await expect
      .element(screen.getByText('登录平台'))
      .toBeInTheDocument()
    await expect
      .element(screen.getByText('输入用户名和密码登录您的账号'))
      .toBeInTheDocument()
    await expect
      .element(
        screen.getByRole('heading', {
          name: '一套基座，承载组织内的所有业务应用',
        })
      )
      .toBeInTheDocument()
    await expect
      .element(screen.getByRole('form', { name: 'mock sign-in form' }))
      .toBeInTheDocument()
  })
})
