<script setup lang="ts">
import type { ICareRecord, IFlower, RecordActionType } from '@florist/contracts'
import { RecordActionType as RecordActionEnum } from '@florist/contracts'
import { onLoad } from '@dcloudio/uni-app'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import ConfirmSheet from '@/components/ConfirmSheet.vue'
import PageHeader from '@/components/PageHeader.vue'
import PlantCover from '@/components/PlantCover.vue'
import AddFlowerSheet from '@/components/sheets/AddFlowerSheet.vue'
import RecordSheet from '@/components/sheets/RecordSheet.vue'
import {
  FLOWER_CARE_DIFFICULTY_LABELS,
  FLOWER_PLACEMENT_LABELS,
  RECORD_ACTION_LABELS,
  RECORD_ACTION_OPTIONS,
  TEXT,
} from '@/constants/ui-text'
import { useFlowersStore, useRecordsStore } from '@/store'
import { resolveMediaUrl } from '@/utils/env'
import { ApiRequestError, errorMessage, showToast } from '@/utils/request'
import { formatDateOnly, formatTimelineTime } from '@/utils/time'

type PageState = 'loading' | 'ready' | 'notFound' | 'deleted' | 'error'
type SectionState = 'loading' | 'ready' | 'error'
type ActiveSheet = 'record' | 'edit' | null

const flowersStore = useFlowersStore()
const recordsStore = useRecordsStore()
const { adviceByFlowerId } = storeToRefs(flowersStore)

const flowerId = ref('')
const flower = ref<IFlower | null>(null)
const pageState = ref<PageState>('loading')
const recordsState = ref<SectionState>('loading')
const adviceState = ref<SectionState>('loading')

const activeSheet = ref<ActiveSheet>(null)
const recordPreset = ref<RecordActionType>(RecordActionEnum.Watering)
const deleteFlowerVisible = ref(false)
const deletingFlower = ref(false)
const deleteRecordVisible = ref(false)
const pendingRecordId = ref('')
const deletingRecord = ref(false)

const adviceItem = computed(() => (flowerId.value ? adviceByFlowerId.value[flowerId.value] ?? null : null))
const records = computed<ICareRecord[]>(() => (flowerId.value ? recordsStore.getRecords(flowerId.value) : []))

const metaColumns = computed(() => {
  const current = flower.value
  if (!current) {
    return []
  }
  const columns: { label: string, value: string }[] = []
  if (current.placement) {
    columns.push({ label: TEXT.detail.metaPlacement, value: FLOWER_PLACEMENT_LABELS[current.placement] })
  }
  if (current.careDifficulty) {
    columns.push({ label: TEXT.detail.metaDifficulty, value: FLOWER_CARE_DIFFICULTY_LABELS[current.careDifficulty] })
  }
  if (current.purchasedAt) {
    columns.push({ label: TEXT.detail.metaPurchasedAt, value: formatDateOnly(current.purchasedAt) })
  }
  return columns
})

function recordImageUrl(record: ICareRecord): string {
  const image = record.images[0]
  if (!image) {
    return ''
  }
  return resolveMediaUrl(image.compressedUrl || image.url)
}

async function loadFlower(): Promise<void> {
  pageState.value = 'loading'
  try {
    const next = await flowersStore.fetchFlower(flowerId.value)
    if (next.isDeleted) {
      pageState.value = 'deleted'
      return
    }
    flower.value = next
    pageState.value = 'ready'
  }
  catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      pageState.value = 'notFound'
      return
    }
    pageState.value = 'error'
  }
}

async function refreshFlowerSilently(): Promise<void> {
  try {
    const next = await flowersStore.fetchFlower(flowerId.value)
    if (!next.isDeleted) {
      flower.value = next
    }
  }
  catch {
    // 保留当前展示
  }
}

async function loadRecords(): Promise<void> {
  recordsState.value = 'loading'
  try {
    await recordsStore.fetchRecords(flowerId.value)
    recordsState.value = 'ready'
  }
  catch {
    recordsState.value = 'error'
  }
}

async function loadAdvice(): Promise<void> {
  adviceState.value = 'loading'
  try {
    await flowersStore.fetchAdvice({ flowerIds: [flowerId.value] })
    adviceState.value = 'ready'
  }
  catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      pageState.value = 'notFound'
      return
    }
    adviceState.value = 'error'
  }
}

function loadAll(): void {
  void loadFlower()
  void loadRecords()
  void loadAdvice()
}

function retryPage(): void {
  loadAll()
}

function retryRecords(): void {
  void loadRecords()
}

function retryAdvice(): void {
  void loadAdvice()
}

function backToGarden(): void {
  uni.switchTab({ url: '/pages/garden/index' })
}

function openRecord(action: RecordActionType): void {
  recordPreset.value = action
  activeSheet.value = 'record'
}

function openEdit(): void {
  activeSheet.value = 'edit'
}

function onRecordSheetVisible(value: boolean): void {
  if (!value) {
    activeSheet.value = null
  }
}

function onEditSheetVisible(value: boolean): void {
  if (!value) {
    activeSheet.value = null
  }
}

function onRecordSuccess(): void {
  activeSheet.value = null
  showToast(TEXT.record.saved)
  void refreshFlowerSilently()
}

function onEditSuccess(updated: IFlower): void {
  activeSheet.value = null
  flower.value = updated
  showToast(TEXT.common.saved)
}

async function confirmDeleteFlower(): Promise<void> {
  if (deletingFlower.value) {
    return
  }
  deletingFlower.value = true
  try {
    await flowersStore.deleteFlower(flowerId.value)
    deleteFlowerVisible.value = false
    showToast(TEXT.common.deleted)
    uni.switchTab({ url: '/pages/garden/index' })
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.common.deleteFailed))
  }
  finally {
    deletingFlower.value = false
  }
}

function askDeleteRecord(recordId: string): void {
  pendingRecordId.value = recordId
  deleteRecordVisible.value = true
}

async function confirmDeleteRecord(): Promise<void> {
  if (deletingRecord.value || pendingRecordId.value.length === 0) {
    return
  }
  deletingRecord.value = true
  try {
    await recordsStore.removeRecord(flowerId.value, pendingRecordId.value)
    deleteRecordVisible.value = false
    pendingRecordId.value = ''
    showToast(TEXT.common.deleted)
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.common.deleteFailed))
  }
  finally {
    deletingRecord.value = false
  }
}

onLoad((options) => {
  const rawId = (options as { id?: string } | undefined)?.id ?? ''
  flowerId.value = decodeURIComponent(rawId)
  if (flowerId.value.length === 0) {
    pageState.value = 'notFound'
    return
  }
  loadAll()
})
</script>

<template>
  <view class="page-shell" style="padding-bottom: 24px">
    <!-- #ifdef H5 -->
    <PageHeader :title="TEXT.detail.navTitle" show-back />
    <!-- #endif -->

    <!-- 整页加载 -->
    <view v-if="pageState === 'loading'" class="flex flex-col gap-3 pt-3">
      <view class="skeleton h-240px w-full rounded-card" />
      <view class="skeleton h-28px w-1/2" />
      <view class="skeleton h-64px w-full" />
      <view class="skeleton h-120px w-full" />
    </view>

    <!-- 404 -->
    <view v-else-if="pageState === 'notFound'" class="mt-16 flex flex-col items-center gap-3">
      <text class="text-15 text-text">{{ TEXT.detail.notFound }}</text>
      <button class="btn-primary px-5" @click="backToGarden">{{ TEXT.detail.backToGarden }}</button>
    </view>

    <!-- 已删除 -->
    <view v-else-if="pageState === 'deleted'" class="mt-16 flex flex-col items-center gap-3">
      <text class="text-15 text-text">{{ TEXT.detail.deleted }}</text>
      <button class="btn-primary px-5" @click="backToGarden">{{ TEXT.detail.backToGarden }}</button>
    </view>

    <!-- 加载失败 -->
    <view v-else-if="pageState === 'error'" class="mt-16 flex flex-col items-center gap-3">
      <text class="text-15 text-text">{{ TEXT.common.loadFailed }}</text>
      <button class="btn-secondary px-5" @click="retryPage">{{ TEXT.common.retry }}</button>
    </view>

    <!-- 成功 -->
    <view v-else-if="pageState === 'ready' && flower" class="pt-2">
      <PlantCover :url="flower.coverUrl" :alt="flower.nickname" :leaf-size="56" />

      <view class="mt-4 flex flex-col gap-1">
        <text class="text-24 font-semibold text-text">{{ flower.nickname }}</text>
        <text v-if="flower.name" class="text-15 text-text">{{ flower.name }}</text>
      </view>

      <view v-if="metaColumns.length > 0" class="mt-3 flex flex-wrap gap-x-4 gap-y-2">
        <view v-for="column in metaColumns" :key="column.label" class="flex flex-col">
          <text class="text-12 text-text">{{ column.label }}</text>
          <text class="mt-1 text-13 text-text">{{ column.value }}</text>
        </view>
      </view>

      <!-- 今日建议 -->
      <view class="card-base mt-5 flex flex-col gap-2 p-4">
        <text class="text-13 font-medium text-text-secondary">{{ TEXT.detail.adviceTitle }}</text>
        <template v-if="adviceItem">
          <text class="text-17 font-semibold text-text">{{ adviceItem.headline }}</text>
          <view v-for="(action, index) in adviceItem.actions" :key="index" class="flex flex-col">
            <text class="text-15 font-medium text-primary">{{ action.label }}</text>
            <text class="text-13 text-text-secondary">{{ action.detail }}</text>
          </view>
          <text class="text-13 text-text-secondary">{{ TEXT.detail.adviceReasonPrefix }}{{ adviceItem.reason }}</text>
        </template>
        <view v-else-if="adviceState === 'loading'" class="flex flex-col gap-2">
          <view class="skeleton h-20px w-3/4" />
          <view class="skeleton h-16px w-full" />
          <view class="skeleton h-16px w-2/3" />
        </view>
        <view v-else class="flex items-center justify-between gap-2">
          <text class="flex-1 text-13 text-text-secondary">{{ TEXT.detail.adviceFailed }}</text>
          <button class="btn-text text-13" @click="retryAdvice">{{ TEXT.common.retry }}</button>
        </view>
      </view>

      <!-- 快捷记录按钮组 -->
      <view class="mt-5 flex flex-wrap gap-2">
        <button
          v-for="action in RECORD_ACTION_OPTIONS"
          :key="action"
          class="btn-secondary px-3"
          @click="openRecord(action)"
        >
          {{ RECORD_ACTION_LABELS[action] }}
        </button>
      </view>

      <!-- 养护记录时间线 -->
      <view class="mt-6 flex flex-col gap-2">
        <text class="section-title">{{ TEXT.detail.recordsTitle }}</text>

        <view v-if="recordsState === 'loading'" class="flex flex-col gap-2">
          <view class="skeleton h-64px w-full" />
          <view class="skeleton h-64px w-full" />
        </view>

        <view v-else-if="recordsState === 'error'" class="flex items-center justify-between gap-2">
          <text class="flex-1 text-15 text-text">{{ TEXT.detail.recordsFailed }}</text>
          <button class="btn-text text-13" @click="retryRecords">{{ TEXT.common.retry }}</button>
        </view>

        <text v-else-if="records.length === 0" class="text-15 text-text">{{ TEXT.detail.recordsEmpty }}</text>

        <view v-else class="flex flex-col gap-2">
          <view v-for="record in records" :key="record.id" class="card-base flex flex-col gap-1 p-4">
            <view class="flex items-center justify-between gap-2">
              <view class="flex flex-1 items-center gap-2">
                <text class="text-15 font-medium text-text">{{ RECORD_ACTION_LABELS[record.actionType] }}</text>
                <text class="text-13 text-text-secondary">{{ formatTimelineTime(record.createdAt) }}</text>
              </view>
              <button
                class="btn-text-alert"
                :aria-label="TEXT.detail.delete"
                @click="askDeleteRecord(record.id)"
              >
                {{ TEXT.detail.delete }}
              </button>
            </view>
            <text v-if="record.note" class="text-15 text-text">{{ record.note }}</text>
            <view v-if="record.images.length > 0" class="mt-1 h-80px w-80px overflow-hidden rounded-control">
              <image
                class="h-full w-full"
                :src="recordImageUrl(record)"
                mode="aspectFill"
                :alt="record.note || RECORD_ACTION_LABELS[record.actionType]"
              />
            </view>
          </view>
        </view>
      </view>

      <!-- 编辑 / 删除 -->
      <view class="mt-6 flex gap-3 pb-6">
        <button class="btn-secondary flex-1" @click="openEdit">{{ TEXT.detail.edit }}</button>
        <button class="btn-danger flex-1" @click="deleteFlowerVisible = true">{{ TEXT.detail.delete }}</button>
      </view>
    </view>

    <RecordSheet
      :visible="activeSheet === 'record'"
      :flower-id="flowerId"
      :preset-action="recordPreset"
      @update:visible="onRecordSheetVisible"
      @success="onRecordSuccess"
    />
    <AddFlowerSheet
      :visible="activeSheet === 'edit'"
      mode="edit"
      :flower="flower"
      @update:visible="onEditSheetVisible"
      @success="onEditSuccess"
    />
    <ConfirmSheet
      :visible="deleteFlowerVisible"
      :title="TEXT.detail.deleteConfirmTitle"
      :body="TEXT.detail.deleteConfirmBody"
      :loading="deletingFlower"
      @update:visible="deleteFlowerVisible = $event"
      @confirm="confirmDeleteFlower"
    />
    <ConfirmSheet
      :visible="deleteRecordVisible"
      :title="TEXT.detail.deleteRecordConfirmTitle"
      :body="TEXT.detail.deleteRecordConfirmBody"
      :loading="deletingRecord"
      @update:visible="deleteRecordVisible = $event"
      @confirm="confirmDeleteRecord"
    />
  </view>
</template>
