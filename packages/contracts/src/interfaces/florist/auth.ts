import type { IUser } from './user'

/**
 * 登录成功返回的会话：POST /auth/login/wechat 响应与 H5 扫码确认后的轮询结果。
 */
export interface AuthSession {
  /** Bearer token，客户端以 Authorization: Bearer <token> 携带，有效期 30 天。 */
  readonly token: string
  /** 当前登录用户。 */
  readonly user: IUser
}
