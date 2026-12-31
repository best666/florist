import type { DailyAdviceItem, DailyAdviceResponse, IFlower, WeatherSnapshot } from '@florist/contracts'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { dailyAdviceApi } from '@/api/ai'
import {
  createFlowerApi,
  deleteFlowerApi,
  getFlowerApi,
  listFlowersApi,
  updateFlowerApi,
  type CreateFlowerPayload,
  type UpdateFlowerPayload,
} from '@/api/flowers'
import { getStoredAdvice, setStoredAdvice } from '@/utils/storage'

export const useFlowersStore = defineStore('flowers', () => {
  const items = ref<IFlower[]>([])
  const loaded = ref(false)

  // 当日建议缓存：以服务端响应 date 为 key，items 按 flowerId 合并
  const adviceDate = ref('')
  const adviceWeather = ref<WeatherSnapshot | null>(null)
  const adviceItems = ref<DailyAdviceItem[]>([])

  function loadAdviceFromStorage(): void {
    const cache = getStoredAdvice()
    if (cache) {
      adviceDate.value = cache.date
      adviceWeather.value = cache.weather
      adviceItems.value = cache.items
    }
  }

  loadAdviceFromStorage()

  function persistAdvice(): void {
    setStoredAdvice(
      adviceDate.value.length > 0
        ? { date: adviceDate.value, weather: adviceWeather.value, items: adviceItems.value }
        : null,
    )
  }

  function clearAdvice(): void {
    adviceDate.value = ''
    adviceWeather.value = null
    adviceItems.value = []
    setStoredAdvice(null)
  }

  function mergeAdvice(response: DailyAdviceResponse, replaceAll: boolean): void {
    if (replaceAll || adviceDate.value !== response.date) {
      adviceDate.value = response.date
      adviceWeather.value = response.weather
      adviceItems.value = response.items.slice()
    }
    else {
      const byId = new Map(adviceItems.value.map(item => [item.flowerId, item]))
      for (const item of response.items) {
        byId.set(item.flowerId, item)
      }
      adviceItems.value = [...byId.values()]
      if (response.weather !== null) {
        adviceWeather.value = response.weather
      }
    }
    persistAdvice()
  }

  const adviceByFlowerId = computed<Record<string, DailyAdviceItem>>(() => {
    const map: Record<string, DailyAdviceItem> = {}
    for (const item of adviceItems.value) {
      map[item.flowerId] = item
    }
    return map
  })

  function upsertItem(flower: IFlower): void {
    const index = items.value.findIndex(item => item.id === flower.id)
    if (index >= 0) {
      items.value.splice(index, 1, flower)
    }
    else {
      items.value.unshift(flower)
    }
  }

  async function fetchList(): Promise<IFlower[]> {
    const res = await listFlowersApi({ silent: true })
    items.value = res.items
    loaded.value = true
    return res.items
  }

  async function createFlower(payload: CreateFlowerPayload): Promise<IFlower> {
    const res = await createFlowerApi(payload, { silent: true })
    upsertItem(res.flower)
    return res.flower
  }

  async function updateFlower(id: string, payload: UpdateFlowerPayload): Promise<IFlower> {
    const res = await updateFlowerApi(id, payload, { silent: true })
    upsertItem(res.flower)
    return res.flower
  }

  async function fetchFlower(id: string): Promise<IFlower> {
    const res = await getFlowerApi(id, { silent: true })
    upsertItem(res.flower)
    return res.flower
  }

  async function deleteFlower(id: string): Promise<void> {
    await deleteFlowerApi(id, { silent: true })
    items.value = items.value.filter(item => item.id !== id)
    adviceItems.value = adviceItems.value.filter(item => item.flowerId !== id)
    persistAdvice()
  }

  async function fetchAdvice(params: { flowerIds?: string[], forceRefresh?: boolean } = {}): Promise<DailyAdviceResponse> {
    const res = await dailyAdviceApi(params, { silent: true })
    const replaceAll = params.flowerIds === undefined || params.flowerIds.length === 0
    mergeAdvice(res, replaceAll)
    return res
  }

  function resetAfterLogout(): void {
    items.value = []
    loaded.value = false
    clearAdvice()
  }

  return {
    items,
    loaded,
    adviceDate,
    adviceWeather,
    adviceItems,
    adviceByFlowerId,
    loadAdviceFromStorage,
    clearAdvice,
    fetchList,
    createFlower,
    updateFlower,
    fetchFlower,
    deleteFlower,
    fetchAdvice,
    resetAfterLogout,
  }
})
