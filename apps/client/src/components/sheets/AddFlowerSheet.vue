<script setup lang="ts">
import type {
  FlowerCareDifficulty,
  FlowerCategory,
  FlowerPlacement,
  IFlower,
  PlantStatus,
} from '@florist/contracts'
import { reactive, ref, watch } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import Sheet from '@/components/Sheet.vue'
import {
  FLOWER_CARE_DIFFICULTY_LABELS,
  FLOWER_CARE_DIFFICULTY_OPTIONS,
  FLOWER_CATEGORY_LABELS,
  FLOWER_CATEGORY_OPTIONS,
  FLOWER_PLACEMENT_LABELS,
  FLOWER_PLACEMENT_OPTIONS,
  PLANT_STATUS_LABELS,
  PLANT_STATUS_OPTIONS,
  TEXT,
} from '@/constants/ui-text'
import { useFlowersStore } from '@/store'
import { resolveMediaUrl } from '@/utils/env'
import {
  buildCreatePayload,
  buildUpdatePayload,
  createEmptyDraft,
  draftFromFlower,
  type FlowerFormDraft,
} from '@/utils/flower-form'
import { errorMessage, showToast } from '@/utils/request'
import { formatDateYMD } from '@/utils/time'
import {
  compressImage,
  pickImage,
  uploadImage,
  validatePickedImage,
  MAX_IMAGE_BYTES,
} from '@/utils/upload'
import { validateFlowerName, validateNote, validateRequiredNickname } from '@/utils/validate'

const props = withDefaults(defineProps<{
  visible: boolean
  mode?: 'create' | 'edit'
  flower?: IFlower | null
  draft?: FlowerFormDraft | null
  prefill?: { name?: string, coverUrl?: string } | null
}>(), {
  mode: 'create',
  flower: null,
  draft: null,
  prefill: null,
})

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'switch-identify', draft: FlowerFormDraft): void
  (e: 'success', flower: IFlower): void
}>()

const flowersStore = useFlowersStore()
const form = reactive<FlowerFormDraft>(createEmptyDraft())
const expanded = ref(false)
const saving = ref(false)
const uploading = ref(false)
const coverPreview = ref('')
const errors = reactive({ nickname: '', name: '', note: '' })
const today = formatDateYMD(new Date())

const categoryOptions = FLOWER_CATEGORY_OPTIONS.map(value => ({ value, label: FLOWER_CATEGORY_LABELS[value] }))
const placementOptions = FLOWER_PLACEMENT_OPTIONS.map(value => ({ value, label: FLOWER_PLACEMENT_LABELS[value] }))
const difficultyOptions = FLOWER_CARE_DIFFICULTY_OPTIONS.map(value => ({ value, label: FLOWER_CARE_DIFFICULTY_LABELS[value] }))
const statusOptions = PLANT_STATUS_OPTIONS.map(value => ({ value, label: PLANT_STATUS_LABELS[value] }))

function readInputValue(event: unknown): string {
  const detail = (event as { detail?: { value?: unknown } }).detail
  return typeof detail?.value === 'string' ? detail.value : ''
}

function initForm(): void {
  let next: FlowerFormDraft
  if (props.mode === 'edit' && props.flower) {
    next = draftFromFlower(props.flower)
  }
  else {
    next = props.draft ? { ...props.draft } : createEmptyDraft()
  }
  if (props.mode === 'create' && props.prefill) {
    if (props.prefill.name) {
      next.name = props.prefill.name
    }
    if (props.prefill.coverUrl) {
      next.coverUrl = props.prefill.coverUrl
    }
  }
  Object.assign(form, next)
  coverPreview.value = form.coverUrl ? resolveMediaUrl(form.coverUrl) : ''
}

watch(() => props.visible, (visible) => {
  if (!visible) {
    return
  }
  errors.nickname = ''
  errors.name = ''
  errors.note = ''
  saving.value = false
  uploading.value = false
  expanded.value = props.mode === 'edit'
  initForm()
})

function onNicknameInput(event: unknown): void {
  form.nickname = readInputValue(event)
  if (errors.nickname) {
    errors.nickname = validateRequiredNickname(form.nickname) ?? ''
  }
}

function onNameInput(event: unknown): void {
  form.name = readInputValue(event)
  errors.name = validateFlowerName(form.name) ?? ''
}

function onNoteInput(event: unknown): void {
  form.note = readInputValue(event)
  errors.note = validateNote(form.note) ?? ''
}

function onPurchasedChange(event: unknown): void {
  form.purchasedAt = readInputValue(event)
}

function toggleCategory(value: FlowerCategory): void {
  form.category = form.category === value ? '' : value
}

function togglePlacement(value: FlowerPlacement): void {
  form.placement = form.placement === value ? '' : value
}

function toggleDifficulty(value: FlowerCareDifficulty): void {
  form.careDifficulty = form.careDifficulty === value ? '' : value
}

function setStatus(value: PlantStatus): void {
  form.careStatus = value
}

function switchToIdentify(): void {
  emit('switch-identify', { ...form })
}

async function pickCover(): Promise<void> {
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
    form.coverUrl = uploaded.url
    coverPreview.value = compressed.previewUrl
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.common.uploadFailed))
  }
  finally {
    uploading.value = false
  }
}

async function submit(): Promise<void> {
  if (saving.value || uploading.value) {
    return
  }
  errors.nickname = validateRequiredNickname(form.nickname) ?? ''
  errors.name = validateFlowerName(form.name) ?? ''
  errors.note = validateNote(form.note) ?? ''
  if (errors.nickname || errors.name || errors.note) {
    return
  }
  saving.value = true
  try {
    const flower = props.mode === 'edit' && props.flower
      ? await flowersStore.updateFlower(props.flower.id, buildUpdatePayload(form))
      : await flowersStore.createFlower(buildCreatePayload(form))
    emit('success', flower)
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.common.saveFailed))
  }
  finally {
    saving.value = false
  }
}
</script>

<template>
  <Sheet
    :visible="visible"
    :title="mode === 'edit' ? TEXT.addFlower.titleEdit : TEXT.addFlower.titleCreate"
    @update:visible="emit('update:visible', $event)"
  >
    <view class="flex flex-col gap-4 pt-1">
      <!-- 顶部二选一（仅添加模式） -->
      <view v-if="mode === 'create'" class="flex rounded-control border border-divider p-1">
        <button
          class="h-40px flex-1 rounded-control text-15 font-medium text-text"
          @click="switchToIdentify"
        >
          {{ TEXT.addFlower.tabIdentify }}
        </button>
        <button class="h-40px flex-1 rounded-control bg-primary-soft text-15 font-medium text-primary">
          {{ TEXT.addFlower.tabManual }}
        </button>
      </view>

      <!-- 昵称（必填） -->
      <view>
        <text class="field-label">{{ TEXT.addFlower.labelNickname }}</text>
        <input
          class="field-input"
          :value="form.nickname"
          :placeholder="TEXT.addFlower.nicknamePlaceholder"
          :aria-label="TEXT.addFlower.labelNickname"
          placeholder-class="placeholder-text"
          :maxlength="20"
          @input="onNicknameInput"
        />
        <text v-if="errors.nickname" class="field-error">{{ errors.nickname }}</text>
      </view>

      <!-- 封面图 -->
      <view>
        <text class="field-label">{{ TEXT.addFlower.labelCover }}</text>
        <view class="flex items-center gap-3">
          <view v-if="coverPreview" class="h-80px w-80px overflow-hidden rounded-control">
            <image
              class="h-full w-full"
              :src="coverPreview"
              mode="aspectFill"
              :alt="form.nickname || TEXT.addFlower.labelCover"
            />
          </view>
          <button
            class="btn-secondary px-3 text-13"
            :disabled="uploading || saving"
            @click="pickCover"
          >
            {{ uploading ? TEXT.common.uploading : (coverPreview ? TEXT.addFlower.changeCover : TEXT.addFlower.addCover) }}
          </button>
        </view>
      </view>

      <!-- 更多信息 -->
      <view>
        <button
          class="flex min-h-44px items-center gap-1 text-15 font-medium text-primary"
          @click="expanded = !expanded"
        >
          <text>{{ TEXT.addFlower.more }}</text>
          <AppIcon :name="expanded ? 'chevron-down' : 'chevron-right'" :size="16" color="primary" />
        </button>

        <view v-if="expanded" class="flex flex-col gap-4 pt-2">
          <view>
            <text class="field-label">{{ TEXT.addFlower.labelName }}</text>
            <input
              class="field-input"
              :value="form.name"
              :placeholder="TEXT.addFlower.namePlaceholder"
              :aria-label="TEXT.addFlower.labelName"
              placeholder-class="placeholder-text"
              :maxlength="40"
              @input="onNameInput"
            />
            <text v-if="errors.name" class="field-error">{{ errors.name }}</text>
          </view>

          <view>
            <text class="field-label">{{ TEXT.addFlower.labelCategory }}</text>
            <view class="flex flex-wrap gap-2">
              <button
                v-for="option in categoryOptions"
                :key="option.value"
                class="chip"
                :class="{ 'chip-active': form.category === option.value }"
                @click="toggleCategory(option.value)"
              >
                {{ option.label }}
              </button>
            </view>
          </view>

          <view>
            <text class="field-label">{{ TEXT.addFlower.labelPlacement }}</text>
            <view class="flex flex-wrap gap-2">
              <button
                v-for="option in placementOptions"
                :key="option.value"
                class="chip"
                :class="{ 'chip-active': form.placement === option.value }"
                @click="togglePlacement(option.value)"
              >
                {{ option.label }}
              </button>
            </view>
          </view>

          <view>
            <text class="field-label">{{ TEXT.addFlower.labelDifficulty }}</text>
            <view class="flex flex-wrap gap-2">
              <button
                v-for="option in difficultyOptions"
                :key="option.value"
                class="chip"
                :class="{ 'chip-active': form.careDifficulty === option.value }"
                @click="toggleDifficulty(option.value)"
              >
                {{ option.label }}
              </button>
            </view>
          </view>

          <view>
            <text class="field-label">{{ TEXT.addFlower.labelPurchasedAt }}</text>
            <picker mode="date" :value="form.purchasedAt || today" :end="today" @change="onPurchasedChange">
              <view class="field-input flex items-center" :class="form.purchasedAt ? 'text-text' : 'text-text-secondary'">
                {{ form.purchasedAt || TEXT.addFlower.pickDate }}
              </view>
            </picker>
          </view>

          <view>
            <text class="field-label">{{ TEXT.addFlower.labelNote }}</text>
            <textarea
              class="field-input min-h-80px py-2"
              :value="form.note"
              :placeholder="TEXT.addFlower.notePlaceholder"
              :aria-label="TEXT.addFlower.labelNote"
              placeholder-class="placeholder-text"
              :maxlength="200"
              auto-height
              @input="onNoteInput"
            />
            <text v-if="errors.note" class="field-error">{{ errors.note }}</text>
          </view>

          <view v-if="mode === 'edit'">
            <text class="field-label">{{ TEXT.addFlower.labelStatus }}</text>
            <view class="flex flex-wrap gap-2">
              <button
                v-for="option in statusOptions"
                :key="option.value"
                class="chip"
                :class="{ 'chip-active': form.careStatus === option.value }"
                @click="setStatus(option.value)"
              >
                {{ option.label }}
              </button>
            </view>
          </view>
        </view>
      </view>

      <button class="btn-primary w-full" :disabled="saving || uploading" @click="submit">
        {{ saving ? TEXT.common.saving : TEXT.common.save }}
      </button>
    </view>
  </Sheet>
</template>
