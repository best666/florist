import type { AuthSession } from '@florist/contracts'
import { apiGet, apiPost, type RequestOptions } from '@/utils/request'

export interface H5ScanStart {
  scene: string
  qrBase64: string
  expiresIn: number
}

export type H5ScanStatus =
  | { status: 'pending' }
  | { status: 'expired' }
  | ({ status: 'confirmed' } & AuthSession)

export function loginWechatApi(code: string): Promise<AuthSession> {
  return apiPost<AuthSession>('/auth/login/wechat', { code }, { silent: true })
}

/** H5 扫码登录第一步：取 scene + 小程序码（qrBase64 形如 data:image/png;base64,...）。 */
export function startH5ScanApi(options?: RequestOptions): Promise<H5ScanStart> {
  return apiPost<H5ScanStart>('/auth/h5/scan', undefined, options)
}

/** H5 轮询扫码状态；confirmed 只返回一次。 */
export function getH5ScanStatusApi(scene: string, options?: RequestOptions): Promise<H5ScanStatus> {
  return apiGet<H5ScanStatus>(`/auth/h5/scan/${encodeURIComponent(scene)}`, undefined, options)
}

/** 小程序确认页：上报 scene + uni.login code。 */
export function confirmWechatScanApi(scene: string, code: string, options?: RequestOptions): Promise<{ confirmed: true }> {
  return apiPost<{ confirmed: true }>('/auth/wechat/scan/confirm', { scene, code }, options)
}
