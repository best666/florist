import type { DailyAdviceResponse, IdentifyPlantResult } from '@florist/contracts'
import { apiPost, type RequestOptions } from '@/utils/request'

export interface DailyAdvicePayload {
  flowerIds?: string[]
  forceRefresh?: boolean
}

export function identifyPlantApi(imageUrl: string, options?: RequestOptions): Promise<IdentifyPlantResult> {
  return apiPost<IdentifyPlantResult>('/ai/identify-plant', { imageUrl }, options)
}

export function dailyAdviceApi(payload: DailyAdvicePayload, options?: RequestOptions): Promise<DailyAdviceResponse> {
  return apiPost<DailyAdviceResponse>('/ai/daily-advice', payload, options)
}
