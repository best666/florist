<script setup lang="ts">
import Sheet from '@/components/Sheet.vue'
import { TEXT } from '@/constants/ui-text'

withDefaults(defineProps<{
  visible: boolean
  title: string
  body: string
  confirmText?: string
  cancelText?: string
  danger?: boolean
  loading?: boolean
}>(), {
  confirmText: TEXT.common.delete,
  cancelText: TEXT.common.cancel,
  danger: true,
  loading: false,
})

const emit = defineEmits<{
  (e: 'update:visible', value: boolean): void
  (e: 'confirm'): void
}>()
</script>

<template>
  <Sheet :visible="visible" :title="title" @update:visible="emit('update:visible', $event)">
    <view class="flex flex-col gap-4 pt-1">
      <text class="text-15 text-text">{{ body }}</text>
      <view class="flex gap-3">
        <button class="btn-secondary flex-1" :disabled="loading" @click="emit('update:visible', false)">
          {{ cancelText }}
        </button>
        <button
          class="flex-1"
          :class="danger ? 'btn bg-alert text-card px-4 h-44px' : 'btn-primary'"
          :disabled="loading"
          @click="emit('confirm')"
        >
          {{ loading ? TEXT.common.saving : confirmText }}
        </button>
      </view>
    </view>
  </Sheet>
</template>
