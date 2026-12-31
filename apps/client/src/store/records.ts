import type { ICareRecord } from '@florist/contracts'
import { defineStore } from 'pinia'
import { ref } from 'vue'
import { createRecordApi, deleteRecordApi, listRecordsApi, type CreateRecordPayload } from '@/api/records'

export const useRecordsStore = defineStore('records', () => {
  const recordsByFlower = ref<Record<string, ICareRecord[]>>({})

  function getRecords(flowerId: string): ICareRecord[] {
    return recordsByFlower.value[flowerId] ?? []
  }

  function setRecords(flowerId: string, records: ICareRecord[]): void {
    recordsByFlower.value = { ...recordsByFlower.value, [flowerId]: records }
  }

  async function fetchRecords(flowerId: string): Promise<ICareRecord[]> {
    const res = await listRecordsApi(flowerId, 50, { silent: true })
    setRecords(flowerId, res.items)
    return res.items
  }

  async function addRecord(flowerId: string, payload: CreateRecordPayload): Promise<ICareRecord> {
    const res = await createRecordApi(flowerId, payload, { silent: true })
    setRecords(flowerId, [res.record, ...getRecords(flowerId)])
    return res.record
  }

  async function removeRecord(flowerId: string, recordId: string): Promise<void> {
    await deleteRecordApi(recordId, { silent: true })
    setRecords(flowerId, getRecords(flowerId).filter(record => record.id !== recordId))
  }

  function clearAll(): void {
    recordsByFlower.value = {}
  }

  return {
    recordsByFlower,
    getRecords,
    fetchRecords,
    addRecord,
    removeRecord,
    clearAll,
  }
})
