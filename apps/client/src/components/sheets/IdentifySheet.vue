<script setup lang="ts">
import type { IdentifyPlantResult } from '@florist/contracts'
import { computed, ref, watch } from 'vue'
import Sheet from '@/components/Sheet.vue'
import { CONFIDENCE_LABELS, TEXT } from '@/constants/ui-text'
import { identifyPlantApi } from '@/api/ai'
import { ApiRequestError, errorMessage } from '@/utils/request'
import {
  compressImage,
  pickImage,
  uploadImage,
  validatePickedImage,
  MAX_IMAGE_BYTES,
} from '@/utils/upload'

type Stage = 'idle' | 'uploading' | 'identifying' | 'result' | 'error'
type ErrorKind = 'unrecognized' | 'unavailable' | 'quota' | 'upload' | 'format'

const props = defineProps<{ visible: boolean }>()

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'use', payload: { speciesName: string, coverUrl: string }): void
  (e: 'manual'): void
}>()

const stage = ref<Stage>('idle')
const errorKind = ref<ErrorKind>('unavailable')
const errorText = ref('')
const previewUrl = ref('')
const imageUrl = ref('')
const result = ref<IdentifyPlantResult | null>(null)
const selectedName = ref('')

const otherCandidates = computed(() => {
  if (!result.value) {
    return []
  }
  return result.value.candidates.filter(candidate => candidate.name !== result.value?.speciesName)
})

const aliasText = computed(() => {
  const names = result.value?.commonNames ?? []
  return names.length > 1 ? names.join('、') : ''
})

const showManualOnly = computed(() => errorKind.value === 'quota')

watch(() => props.visible, (visible) => {
  if (!visible) {
    return
  }
  stage.value = 'idle'
  errorKind.value = 'unavailable'
  errorText.value = ''
  previewUrl.value = ''
  imageUrl.value = ''
  result.value = null
  selectedName.value = ''
})

async function runIdentify(): Promise<void> {
  stage.value = 'identifying'
  try {
    const res = await identifyPlantApi(imageUrl.value, { silent: true })
    if (res.identified) {
      result.value = res
      selectedName.value = res.speciesName || res.candidates[0]?.name || ''
      stage.value = 'result'
      return
    }
    stage.value = 'error'
    errorKind.value = 'unrecognized'
    errorText.value = TEXT.identify.failed
  }
  catch (error) {
    stage.value = 'error'
    if (error instanceof ApiRequestError && error.status === 429) {
      errorKind.value = 'quota'
      errorText.value = TEXT.identify.quota
      return
    }
    if (error instanceof ApiRequestError && error.status === 0) {
      errorKind.value = 'unavailable'
      errorText.value = TEXT.common.networkFailed
      return
    }
    errorKind.value = 'unavailable'
    errorText.value = TEXT.identify.unavailable
  }
}

async function chooseAndIdentify(): Promise<void> {
  const picked = await pickImage()
  if (!picked) {
    return
  }
  const invalid = validatePickedImage(picked)
  if (invalid) {
    stage.value = 'error'
    errorKind.value = 'format'
    errorText.value = invalid
    return
  }
  previewUrl.value = picked.previewUrl
  stage.value = 'uploading'
  try {
    const compressed = await compressImage(picked)
    if (compressed.size > MAX_IMAGE_BYTES) {
      stage.value = 'error'
      errorKind.value = 'format'
      errorText.value = TEXT.common.imageTooLarge
      return
    }
    previewUrl.value = compressed.previewUrl
    const uploaded = await uploadImage(compressed)
    imageUrl.value = uploaded.url
    result.value = null
    await runIdentify()
  }
  catch (error) {
    stage.value = 'error'
    errorKind.value = 'upload'
    errorText.value = errorMessage(error, TEXT.common.uploadFailed)
  }
}

async function retryIdentify(): Promise<void> {
  if (imageUrl.value.length === 0) {
    await chooseAndIdentify()
    return
  }
  await runIdentify()
}

function selectCandidate(name: string): void {
  selectedName.value = name
}

function useSelected(): void {
  const current = result.value
  if (!current || imageUrl.value.length === 0) {
    return
  }
  const speciesName = selectedName.value || current.speciesName
  emit('use', { speciesName, coverUrl: imageUrl.value })
}

function pickAgain(): void {
  void chooseAndIdentify()
}

function goManual(): void {
  emit('manual')
}

function onSheetVisible(value: boolean): void {
  emit('update:visible', value)
}
</script>

<template>
  <Sheet :visible="visible" :title="TEXT.identify.title" @update:visible="onSheetVisible">
    <view class="flex flex-col gap-4 pt-1">
      <!-- 空：选图区 -->
      <view v-if="stage === 'idle'" class="flex flex-col items-center gap-3 py-6">
        <button class="btn-primary px-6" @click="chooseAndIdentify">
          {{ TEXT.identify.pick }}
        </button>
        <text class="text-13 text-text-secondary">{{ TEXT.identify.hint }}</text>
      </view>

      <!-- 加载：上传中 / 识别中 -->
      <view v-if="stage === 'uploading' || stage === 'identifying'" class="flex flex-col items-center gap-3 py-4">
        <view v-if="previewUrl" class="h-160px w-160px overflow-hidden rounded-control">
          <image class="h-full w-full" :src="previewUrl" mode="aspectFill" :alt="TEXT.identify.title" />
        </view>
        <text class="text-15 text-text">
          {{ stage === 'uploading' ? TEXT.identify.uploading : TEXT.identify.identifying }}
        </text>
      </view>

      <!-- 错误 -->
      <view v-if="stage === 'error'" class="flex flex-col gap-3 py-2">
        <text class="text-15 text-text">{{ errorText }}</text>
        <view class="flex gap-3">
          <button v-if="!showManualOnly" class="btn-secondary flex-1" @click="pickAgain">
            {{ errorKind === 'unavailable' ? TEXT.common.retry : TEXT.identify.repick }}
          </button>
          <button class="btn-primary flex-1" @click="goManual">
            {{ TEXT.identify.manual }}
          </button>
        </view>
      </view>

      <!-- 成功：结果卡 -->
      <view v-if="stage === 'result' && result" class="flex flex-col gap-4">
        <view class="flex items-center gap-3">
          <view v-if="previewUrl" class="h-64px w-64px flex-none overflow-hidden rounded-control">
            <image class="h-full w-full" :src="previewUrl" mode="aspectFill" :alt="selectedName" />
          </view>
          <button class="btn-text" @click="pickAgain">{{ TEXT.identify.repick }}</button>
        </view>

        <view class="card-base flex flex-col gap-2 p-4">
          <text class="text-13 text-text-secondary">{{ TEXT.identify.resultTitle }}</text>
          <text class="text-20 font-semibold text-text">{{ selectedName || result.speciesName }}</text>
          <text class="text-13 text-text-secondary">{{ TEXT.identify.confidencePrefix }}{{ CONFIDENCE_LABELS[result.confidence] }}</text>
          <text v-if="aliasText" class="text-13 text-text-secondary">{{ TEXT.identify.aliasPrefix }}{{ aliasText }}</text>

          <view v-if="otherCandidates.length > 0 || result.candidates.length > 1" class="flex flex-col gap-2 pt-1">
            <text class="text-13 text-text-secondary">{{ TEXT.identify.otherCandidates }}</text>
            <view class="flex flex-wrap gap-2">
              <button
                v-for="candidate in result.candidates"
                :key="candidate.name"
                class="chip"
                :class="{ 'chip-active': selectedName === candidate.name }"
                @click="selectCandidate(candidate.name)"
              >
                {{ candidate.name }}
              </button>
            </view>
          </view>
        </view>

        <view v-if="result.careSummary" class="card-base flex flex-col gap-2 p-4">
          <view class="flex gap-2">
            <text class="w-48px flex-none text-13 text-text-secondary">{{ TEXT.identify.careLight }}</text>
            <text class="flex-1 text-15 text-text">{{ result.careSummary.light }}</text>
          </view>
          <view class="flex gap-2">
            <text class="w-48px flex-none text-13 text-text-secondary">{{ TEXT.identify.careWatering }}</text>
            <text class="flex-1 text-15 text-text">{{ result.careSummary.watering }}</text>
          </view>
          <view class="flex gap-2">
            <text class="w-48px flex-none text-13 text-text-secondary">{{ TEXT.identify.careFertilizing }}</text>
            <text class="flex-1 text-15 text-text">{{ result.careSummary.fertilizing }}</text>
          </view>
          <view class="flex gap-2">
            <text class="w-48px flex-none text-13 text-text-secondary">{{ TEXT.identify.careNotes }}</text>
            <text class="flex-1 text-15 text-text">{{ result.careSummary.notes }}</text>
          </view>
        </view>

        <view class="flex flex-col gap-1">
          <button class="btn-primary w-full" @click="useSelected">{{ TEXT.identify.use }}</button>
          <button class="btn-text w-full" @click="goManual">{{ TEXT.identify.manual }}</button>
        </view>
      </view>
    </view>
  </Sheet>
</template>
