<script setup lang="ts">
import { computed } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import { resolveMediaUrl } from '@/utils/env'

const props = withDefaults(defineProps<{ url?: string | null; alt: string; rounded?: 'card' | 'none'; leafSize?: number }>(), {
  url: null,
  rounded: 'card',
  leafSize: 40,
})

const src = computed(() => resolveMediaUrl(props.url))
</script>

<template>
  <view class="relative w-full overflow-hidden bg-primary-soft" :class="rounded === 'card' ? 'rounded-card' : ''">
    <view style="padding-bottom: 100%" />
    <image
      v-if="src"
      class="absolute left-0 top-0 h-full w-full"
      :src="src"
      mode="aspectFill"
      :alt="alt"
    />
    <view v-else class="absolute left-0 top-0 flex h-full w-full items-center justify-center">
      <AppIcon name="leaf" :size="leafSize" color="primary" />
    </view>
  </view>
</template>
