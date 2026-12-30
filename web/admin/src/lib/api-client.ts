import axios, { AxiosError, type InternalAxiosRequestConfig } from 'axios'
import { getAppConfig } from '@/lib/config'
import { useAuthStore } from '@/stores/auth-store'

export interface ApiEnvelope<T = unknown> {
  code?: string
  message?: string
  data: T
  request_id?: string
  detail?: unknown
}

export class ApiError extends Error {
  status: number
  code?: string
  requestId?: string
  detail?: unknown

  constructor(message: string, error: AxiosError<ApiEnvelope>) {
    super(error.response?.data?.message || message)
    this.name = 'ApiError'
    this.status = error.response?.status ?? 0
    this.code = error.response?.data?.code
    this.requestId = error.response?.data?.request_id
    this.detail = error.response?.data?.detail
  }
}

export function getApiErrorStatus(error: unknown): number {
  return error instanceof ApiError ? error.status : 0
}

function baseConfig() {
  return {
    baseURL: getAppConfig().apiBaseUrl,
    withCredentials: true,
    headers: { 'Content-Type': 'application/json' },
  }
}

export const apiClient = axios.create(baseConfig())
const refreshClient = axios.create(baseConfig())
let refreshRequest: Promise<unknown> | null = null

apiClient.interceptors.response.use(
  (response) => response.data?.data ?? response.data,
  async (error: AxiosError<ApiEnvelope>) => {
    const original = error.config as
      | (InternalAxiosRequestConfig & { _retry?: boolean })
      | undefined
    const url = original?.url || ''
    const skipRefresh =
      !original ||
      original._retry ||
      url.includes('/auth/login') ||
      url.includes('/auth/refresh') ||
      url.includes('/auth/session') ||
      url.includes('/auth/logout') ||
      url.includes('/auth/sso/')

    if (error.response?.status !== 401 || skipRefresh) {
      return Promise.reject(new ApiError(error.message, error))
    }

    original._retry = true
    try {
      if (!refreshRequest) {
        refreshRequest = refreshClient
          .post('/api/v1/auth/refresh')
          .finally(() => {
            refreshRequest = null
          })
      }
      await refreshRequest
      useAuthStore.getState().auth.setAuthenticated(true)
      useAuthStore.getState().auth.expireCapabilities()
      return apiClient.request(original)
    } catch (refreshError) {
      useAuthStore.getState().auth.reset()
      if (typeof window !== 'undefined' && window.location.pathname !== '/admin/sign-in') {
        window.location.assign(
          adminSignInLocation(window.location.pathname, window.location.search)
        )
      }
      return Promise.reject(
        refreshError instanceof AxiosError
          ? new ApiError(refreshError.message, refreshError as AxiosError<ApiEnvelope>)
          : refreshError
      )
    }
  }
)

export function adminSignInLocation(pathname: string, search: string): string {
  const returnTo = `${pathname}${search}`
  return `/admin/sign-in?return_to=${encodeURIComponent(returnTo)}`
}

export async function apiGet<T>(url: string, params?: object): Promise<T> {
  return apiClient.get(url, { params }) as Promise<T>
}

export async function apiPost<T>(url: string, data?: object): Promise<T> {
  return apiClient.post(url, data) as Promise<T>
}

export async function apiPut<T>(url: string, data?: object): Promise<T> {
  return apiClient.put(url, data) as Promise<T>
}

export async function apiPatch<T>(url: string, data?: object): Promise<T> {
  return apiClient.patch(url, data) as Promise<T>
}

export async function apiDelete<T>(url: string): Promise<T> {
  return apiClient.delete(url) as Promise<T>
}

async function consumeSSEStream<TEvent>(
  url: string,
  init: RequestInit,
  onEvent: (event: TEvent) => void
): Promise<void> {
  const base = getAppConfig().apiBaseUrl.replace(/\/$/, '')
  const fullUrl = url.startsWith('http') ? url : `${base}${url}`

  const doFetch = () =>
    fetch(fullUrl, {
      ...init,
      credentials: 'include',
      headers: {
        Accept: 'text/event-stream',
        ...(init.headers ?? {}),
      },
    })

  let res = await doFetch()
  if (res.status === 401) {
    try {
      if (!refreshRequest) {
        refreshRequest = refreshClient
          .post('/api/v1/auth/refresh')
          .finally(() => {
            refreshRequest = null
          })
      }
      await refreshRequest
      useAuthStore.getState().auth.setAuthenticated(true)
      useAuthStore.getState().auth.expireCapabilities()
      res = await doFetch()
    } catch {
      useAuthStore.getState().auth.reset()
      if (
        typeof window !== 'undefined' &&
        window.location.pathname !== '/admin/sign-in'
      ) {
        window.location.assign(
          adminSignInLocation(window.location.pathname, window.location.search)
        )
      }
      throw new Error('登录已过期，请重新登录')
    }
  }

  if (!res.ok) {
    let message = `请求失败 (${res.status})`
    try {
      const errBody = (await res.json()) as { message?: string }
      if (errBody?.message) message = errBody.message
    } catch {
      // ignore non-json error body
    }
    throw new Error(message)
  }

  if (!res.body) {
    throw new Error('浏览器不支持流式响应')
  }

  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''

  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    const parts = buffer.split('\n\n')
    buffer = parts.pop() ?? ''
    for (const part of parts) {
      const lines = part.split('\n')
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (!payload) continue
        try {
          onEvent(JSON.parse(payload) as TEvent)
        } catch {
          // ignore malformed SSE frame
        }
      }
    }
  }
}

export async function apiPostStream<TEvent>(
  url: string,
  data: object,
  onEvent: (event: TEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return consumeSSEStream(
    url,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
      signal,
    },
    onEvent
  )
}

export async function apiGetStream<TEvent>(
  url: string,
  onEvent: (event: TEvent) => void,
  signal?: AbortSignal
): Promise<void> {
  return consumeSSEStream(url, { method: 'GET', signal }, onEvent)
}
