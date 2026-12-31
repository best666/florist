import type {
  FlowerCareDifficulty,
  FlowerCategory,
  FlowerPlacement,
  IFlower,
  PlantStatus,
} from '@florist/contracts'
import { apiDelete, apiGet, apiPatch, apiPost, type RequestOptions } from '@/utils/request'

export interface CreateFlowerPayload {
  nickname: string
  name?: string | null
  category?: FlowerCategory | null
  placement?: FlowerPlacement | null
  careDifficulty?: FlowerCareDifficulty | null
  purchasedAt?: string
  note?: string | null
  coverUrl?: string | null
}

export interface UpdateFlowerPayload {
  nickname?: string
  name?: string | null
  category?: FlowerCategory | null
  placement?: FlowerPlacement | null
  careDifficulty?: FlowerCareDifficulty | null
  careStatus?: PlantStatus
  purchasedAt?: string
  note?: string | null
  coverUrl?: string | null
}

export function listFlowersApi(options?: RequestOptions): Promise<{ items: IFlower[] }> {
  return apiGet<{ items: IFlower[] }>('/flowers', undefined, options)
}

export function createFlowerApi(payload: CreateFlowerPayload, options?: RequestOptions): Promise<{ flower: IFlower }> {
  return apiPost<{ flower: IFlower }>('/flowers', payload, options)
}

export function getFlowerApi(id: string, options?: RequestOptions): Promise<{ flower: IFlower }> {
  return apiGet<{ flower: IFlower }>(`/flowers/${encodeURIComponent(id)}`, undefined, options)
}

export function updateFlowerApi(id: string, payload: UpdateFlowerPayload, options?: RequestOptions): Promise<{ flower: IFlower }> {
  return apiPatch<{ flower: IFlower }>(`/flowers/${encodeURIComponent(id)}`, payload, options)
}

export function deleteFlowerApi(id: string, options?: RequestOptions): Promise<{ deleted: true }> {
  return apiDelete<{ deleted: true }>(`/flowers/${encodeURIComponent(id)}`, options)
}
