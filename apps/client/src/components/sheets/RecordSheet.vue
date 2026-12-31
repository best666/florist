<script setup lang="ts">
import type { ICareRecord, RecordActionType } from '@florist/contracts'
import { RecordActionType as RecordActionEnum } from '@florist/contracts'
import { reactive, ref, watch } from 'vue'
import Sheet from '@/components/Sheet.vue'
import { RECORD_ACTION_LABELS, RECORD_ACTION_OPTIONS, TEXT } from '@/constants/ui-text'
import { useRecordsStore } from '@/store'
import { errorMessage, showToast } from '@/utils/request'
import { formatDateYMD, formatTimeHM } from '@/utils/time'
import {
  compressImage,
  pickImage,
  uploadImage,
  validatePickedImage,
  MAX_IMAGE_BYTES,
} from '@/utils/upload'
import { validateNote } from '@/utils/validate'

const props = withDefaults(defineProps<{
  visible: boolean
  flowerId: string
  presetAction?: RecordActionType
}>(), {
  presetAction: RecordActionEnum.Watering,
})

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'success', record: ICareRecord): void
}>()

const recordsStore = useRecordsStore()
const action = ref<RecordActionType>(RecordActionEnum.Watering)
const note = ref('')
const noteError = ref('')
const timeError = ref('')
const dateValue = ref('')
const timeValue = ref('')
const imageUrl = ref('')
const imagePreview = ref('')
const uploading = ref(false)
const saving = ref(false)

const actionOptions = RECORD_ACTION_OPTIONS.map(value => ({ value, label: RECORD_ACTION_LABELS[value] }))

function readInputValue(event: unknown): string {
  const detail = (event as { detail?: { value?: unknown } }).detail
  return typeof detail?.value === 'string' ? detail.value : ''
}

function resetTimeToNow(): void {
  const now = new Date()
  dateValue.value = formatDateYMD(now)
  timeValue.value = formatTimeHM(now)
}

watch(() => props.visible, (visible) => {
  if (!visible) {
    return
  }
  action.value = props.presetAction
  note.value = ''
  noteError.value = ''
  timeError.value = ''
  imageUrl.value = ''
  imagePreview.value = ''
  uploading.value = false
  saving.value = false
  resetTimeToNow()
})

function selectAction(value: RecordActionType): void {
  action.value = value
}

function onNoteInput(event: unknown): void {
  note.value = readInputValue(event)
  noteError.value = validateNote(note.value) ?? ''
}

function onDateChange(event: unknown): void {
  dateValue.value = readInputValue(event)
}

function onTimeChange(event: unknown): void {
  timeValue.value = readInputValue(event)
}

async function pickRecordImage(): Promise<void> {
  if (uploading.value || saving.value) {
    return
  }
  const picked = await pickImage()
  if (!picked) {
    return
  }
  const invalid = validatePickedImage(picked)
  if (invalid) {
    showToast(invalid)
    return
  }
  uploading.value = true
  try {
    const compressed = await compressImage(picked)
    if (compressed.size > MAX_IMAGE_BYTES) {
      showToast(TEXT.common.imageTooLarge)
      return
    }
    const uploaded = await uploadImage(compressed)
    imageUrl.value = uploaded.url
    imagePreview.value = compressed.previewUrl
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.common.uploadFailed))
  }
  finally {
    uploading.value = false
  }
}

function removeImage(): void {
  imageUrl.value = ''
  imagePreview.value = ''
}

function buildCreatedAt(): Date | null {
  const [year, month, day] = dateValue.value.split('-').map(part => Number.parseInt(part, 10))
  const [hour, minute] = timeValue.value.split(':').map(part => Number.parseInt(part, 10))
  if (!year || !month || !day || Number.isNaN(hour) || Number.isNaN(minute)) {
    return null
  }
  const when = new Date(year, month - 1, day, hour, minute, 0, 0)
  return Number.isNaN(when.getTime()) ? null : when
}

async function submit(): Promise<void> {
  if (saving.value || uploading.value) {
    return
  }
  noteError.value = validateNote(note.value) ?? ''
  const when = buildCreatedAt()
  if (!when || when.getTime() > Date.now()) {
    timeError.value = TEXT.record.timeInvalid
    return
  }
  timeError.value = ''
  if (noteError.value) {
    return
  }
  saving.value = true
  try {
    const record = await recordsStore.addRecord(props.flowerId, {
      actionType: action.value,
      note: note.value.trim(),
      ...(imageUrl.value.length > 0 ? { imageUrl: imageUrl.value } : {}),
      createdAt: when.toISOString(),
    })
    emit('success', record)
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.record.saveFailed))
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <Sheet :visible="visible" :title="TEXT.record.title" @update:visible="emit('update:visible', $event)">
    <view class="flex flex-col gap-4 pt-1">
      <!-- 动作 -->
      <view>
        <text class="field-label">{{ TEXT.record.labelAction }}</text>
        <view class="flex flex-wrap gap-2">
          <button
            v-for="option in actionOptions"
            :key="option.value"
            class="chip"
            :class="{ 'chip-active': action === option.value }"
            @click="selectAction(option.value)"
          >
            {{ option.label }}
          </button>
        </view>
      </view>

      <!-- 备注 -->
      <view>
        <text class="field-label">{{ TEXT.record.labelNote }}</text>
        <textarea
          class="field-input min-h-80px py-2"
          :value="note"
          :placeholder="TEXT.record.notePlaceholder"
          :aria-label="TEXT.record.labelNote"
          placeholder-class="placeholder-text"
          :maxlength="200"
          auto-height
          @input="onNoteInput"
        />
        <text v-if="noteError" class="field-error">{{ noteError }}</text>
      </view>

      <!-- 图片 -->
      <view>
        <text class="field-label">{{ TEXT.record.labelImage }}</text>
        <view class="flex items-center gap-3">
          <view v-if="imagePreview" class="h-80px w-80px overflow-hidden rounded-control">
            <image class="h-full w-full" :src="imagePreview" mode="aspectFill" :alt="TEXT.record.labelImage" />
          </view>
          <button class="btn-secondary px-3 text-13" :disabled="uploading || saving" @click="pickRecordImage">
            {{ uploading ? TEXT.common.uploading : TEXT.record.addImage }}
          </button>
          <button v-if="imagePreview" class="btn-text-alert" :disabled="saving" @click="removeImage">
            {{ TEXT.record.removeImage }}
          </button>
        </view>
      </view>

      <!-- 时间 -->
      <view>
        <text class="field-label">{{ TEXT.record.labelTime }}</text>
        <view class="flex gap-2">
          <picker class="flex-1" mode="date" :value="dateValue" @change="onDateChange">
            <view class="field-input flex items-center">{{ dateValue }}</view>
          </picker>
          <picker class="flex-1" mode="time" :value="timeValue" @change="onTimeChange">
            <view class="field-input flex items-center">{{ timeValue }}</view>
          </picker>
        </view>
        <text v-if="timeError" class="field-error">{{ timeError }}</text>
      </view>

      <button class="btn-primary w-full" :disabled="saving || uploading" @click="submit">
        {{ saving ? TEXT.common.saving : TEXT.common.save }}
      </button>
    </view>
  </Sheet>
</template>
