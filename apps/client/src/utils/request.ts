import { TEXT } from '@/constants/ui-text'
import { getApiBaseUrl } from './env'
import { clearAuthStorage, getStoredToken } from './storage'

export class ApiRequestError extends Error {
  public readonly status: number
  public readonly code: string

  public constructor(message: string, status: number, code: string) {
    super(message)
    this.name = 'ApiRequestError'
    this.status = status
    this.code = code
  }
}

type UnauthorizedHandler = () => void
let unauthorizedHandler: UnauthorizedHandler | null = null

export function setUnauthorizedHandler(handler: UnauthorizedHandler | null): void {
  unauthorizedHandler = handler
}

export interface RequestOptions {
  /** 错误不弹 toast，由页面呈现为内联状态。 */
  silent?: boolean
  timeout?: number
}

interface RequestConfig extends RequestOptions {
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE'
  path: string
  data?: unknown
}

const DEFAULT_TIMEOUT = 15000

export function showToast(message: string): void {
  uni.showToast({ title: message, icon: 'none', duration: 2200 })
}

export function errorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiRequestError && error.message.length > 0) {
    return error.message
  }

  return fallback
}

function fallbackMessage(status: number): string {
  if (status === 429) {
    return TEXT.common.rateLimited
  }

  if (status >= 500) {
    return TEXT.common.serverError
  }

  if (status === 404) {
    return TEXT.common.notFound
  }

  return TEXT.common.serverError
}

/** 401：清本地登录态 + 提示 + 通知 auth store 回首页登录引导。 */
export function triggerUnauthorized(): void {
  clearAuthStorage()
  showToast(TEXT.common.loginExpired)
  if (unauthorizedHandler) {
    unauthorizedHandler()
  }
}

interface UniResponse {
  statusCode: number
  data: unknown
}

function sendRequest<T>(config: RequestConfig): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const url = `${getApiBaseUrl()}${config.path.startsWith('/') ? '' : '/'}${config.path}`
    const header: Record<string, string> = {}
    const token = getStoredToken()
    if (token.length > 0) {
      header.Authorization = `Bearer ${token}`
    }

    const method = config.method
    const body = config.data
    const isWrite = method === 'POST' || method === 'PATCH'
    if (isWrite) {
      header['Content-Type'] = 'application/json'
    }

    uni.request({
      url,
      method: method as 'GET' | 'POST' | 'DELETE' | 'OPTIONS' | 'HEAD' | 'PUT' | 'TRACE' | 'CONNECT',
      header,
      ...(body === undefined ? {} : { data: body as Record<string, unknown> }),
      timeout: config.timeout ?? DEFAULT_TIMEOUT,
      success: (raw) => {
        const response = raw as unknown as UniResponse
        const status = response.statusCode
        if (status >= 200 && status < 300) {
          resolve(response.data as T)
          return
        }

        const payload = (response.data ?? {}) as { code?: unknown; message?: unknown }
        const code = typeof payload.code === 'string' ? payload.code : `HTTP_${status}`
        const message = typeof payload.message === 'string' && payload.message.length > 0
          ? payload.message
          : fallbackMessage(status)

        if (status === 401) {
          triggerUnauthorized()
          reject(new ApiRequestError(TEXT.common.loginExpired, 401, code))
          return
        }

        if (!config.silent) {
          showToast(message)
        }
        reject(new ApiRequestError(message, status, code))
      },
      fail: () => {
        if (!config.silent) {
          showToast(TEXT.common.networkFailed)
        }
        reject(new ApiRequestError(TEXT.common.networkFailed, 0, 'NETWORK_ERROR'))
      },
    })
  })
}

export function apiGet<T>(path: string, query?: Record<string, unknown>, options?: RequestOptions): Promise<T> {
  return sendRequest<T>({ method: 'GET', path, ...(query === undefined ? {} : { data: query }), ...options })
}

export function apiPost<T>(path: string, data?: unknown, options?: RequestOptions): Promise<T> {
  return sendRequest<T>({ method: 'POST', path, ...(data === undefined ? {} : { data }), ...options })
}

export function apiPatch<T>(path: string, data?: unknown, options?: RequestOptions): Promise<T> {
  return sendRequest<T>({ method: 'PATCH', path, ...(data === undefined ? {} : { data }), ...options })
}

export function apiDelete<T>(path: string, options?: RequestOptions): Promise<T> {
  return sendRequest<T>({ method: 'DELETE', path, ...options })
}
