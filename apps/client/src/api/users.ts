import type { IUser } from '@florist/contracts'
import { apiGet, apiPatch, type RequestOptions } from '@/utils/request'

export interface UpdateMePayload {
  nickname?: string
  avatarUrl?: string
  cityName?: string
}

export function getMeApi(options?: RequestOptions): Promise<{ user: IUser }> {
  return apiGet<{ user: IUser }>('/users/me', undefined, options)
}

export function updateMeApi(payload: UpdateMePayload, options?: RequestOptions): Promise<{ user: IUser }> {
  return apiPatch<{ user: IUser }>('/users/me', payload, options)
}
