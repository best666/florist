<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { TEXT } from '@/constants/ui-text'
import { getAppTitle } from '@/utils/env'

const props = withDefaults(defineProps<{ title?: string; showBack?: boolean }>(), {
  title: '',
  showBack: false,
})

const displayTitle = computed(() => props.title || getAppTitle())

function goBack(): void {
  uni.navigateBack({
    delta: 1,
    fail: () => {
      uni.switchTab({ url: '/pages/garden/index' })
    },
  })
}
</script>

<template>
  <view style="padding-top: env(safe-area-inset-top)">
    <view class="relative flex h-44px items-center justify-center">
      <button
        v-if="showBack"
        class="icon-btn absolute left-0 top-0"
        :aria-label="TEXT.common.back"
        @click="goBack"
      >
        <AppIcon name="back" :size="20" color="text" />
      </button>
      <text class="text-20 font-semibold text-text">{{ displayTitle }}</text>
    </view>
  </view>
</template>
