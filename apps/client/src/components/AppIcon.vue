<script setup lang="ts">
import { computed } from 'vue'
import type { TokenColor } from '@/constants/tokens'
import { buildIconSrc, type IconName } from '@/utils/icons'

const props = withDefaults(defineProps<{ name: IconName; size?: number; color?: TokenColor }>(), {
  size: 20,
  color: 'text',
})

const src = computed(() => buildIconSrc(props.name, props.size, props.color))
</script>

<template>
  <image
    class="block flex-none"
    :src="src"
    :style="{ width: `${size}px`, height: `${size}px` }"
    mode="aspectFit"
    aria-hidden="true"
  />
</template>
