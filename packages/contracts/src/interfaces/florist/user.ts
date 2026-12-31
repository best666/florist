import type { IsoDateTimeString } from './common'

/** 用户状态。 */
export type UserStatus = 'normal' | 'disabled'

/**
 * 用户对外资料，对应 GET/PATCH /users/me 返回的 user。不包含哈希与经纬度字段。
 */
export interface IUser {
  /** 用户唯一标识，格式 usr-{timestamp}-{random8}。 */
  readonly id: string
  /** 昵称，0–20 字；新用户为空字符串。 */
  readonly nickname: string
  /** 头像地址。 */
  readonly avatarUrl: string | null
  /** 城市名（Open-Meteo 解析后的 name）；未设置为 null。 */
  readonly cityName: string | null
  /** 用户状态。 */
  readonly status: UserStatus
  /** 最近登录时间。 */
  readonly lastLoginAt: IsoDateTimeString | null
  /** 创建时间。 */
  readonly createdAt: IsoDateTimeString
  /** 更新时间。 */
  readonly updatedAt: IsoDateTimeString
}
