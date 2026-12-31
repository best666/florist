import type { ICareRecord, RecordActionType } from '@florist/contracts'
import { apiDelete, apiGet, apiPost, type RequestOptions } from '@/utils/request'

export interface CreateRecordPayload {
  actionType: RecordActionType
  note?: string
  imageUrl?: string
  createdAt?: string
}

export function listRecordsApi(flowerId: string, limit = 50, options?: RequestOptions): Promise<{ items: ICareRecord[] }> {
  return apiGet<{ items: ICareRecord[] }>(
    `/flowers/${encodeURIComponent(flowerId)}/records`,
    { limit },
    options,
  )
}

export function createRecordApi(flowerId: string, payload: CreateRecordPayload, options?: RequestOptions): Promise<{ record: ICareRecord }> {
  return apiPost<{ record: ICareRecord }>(`/flowers/${encodeURIComponent(flowerId)}/records`, payload, options)
}

export function deleteRecordApi(recordId: string, options?: RequestOptions): Promise<{ deleted: true }> {
  return apiDelete<{ deleted: true }>(`/records/${encodeURIComponent(recordId)}`, options)
}
