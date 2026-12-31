<script setup lang="ts">
import AppIcon from '@/components/AppIcon.vue'
import { TEXT } from '@/constants/ui-text'

withDefaults(defineProps<{ visible: boolean; title?: string }>(), {
  title: '',
})

const emit = defineEmits<{ (e: 'update:visible', value: boolean): void }>()

function close(): void {
  emit('update:visible', false)
}
</script>

<template>
  <view
    v-if="visible"
    class="fixed left-0 top-0 right-0 bottom-0 z-50"
    role="dialog"
    aria-modal="true"
  >
    <view class="mask absolute left-0 top-0 right-0 bottom-0" @click="close" />
    <view
      class="sheet-panel absolute left-0 right-0 bottom-0 flex max-h-85vh flex-col rounded-t-card bg-card shadow-card"
      style="padding-bottom: env(safe-area-inset-bottom)"
    >
      <view class="flex items-center justify-between px-4 pb-1 pt-3">
        <text class="text-17 font-semibold text-text">{{ title }}</text>
        <button class="icon-btn -mr-2" :aria-label="TEXT.common.close" @click="close">
          <AppIcon name="close" :size="20" color="text" />
        </button>
      </view>
      <scroll-view scroll-y class="min-h-0 flex-1 px-4 pb-4">
        <slot />
      </scroll-view>
    </view>
  </view>
</template>
