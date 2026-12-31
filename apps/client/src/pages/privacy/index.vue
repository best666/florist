<script setup lang="ts">
import PageHeader from '@/components/PageHeader.vue'
import { TEXT } from '@/constants/ui-text'
</script>

<template>
  <view class="page-shell" style="padding-bottom: 24px">
    <!-- #ifdef H5 -->
    <PageHeader :title="TEXT.legal.privacyTitle" show-back />
    <!-- #endif -->
    <view class="mt-3 flex flex-col gap-3">
      <text class="text-12 text-text">{{ TEXT.legal.sharedBy }}</text>
      <text
        v-for="(paragraph, index) in TEXT.legal.privacyParagraphs"
        :key="index"
        class="text-15 text-text"
      >
        {{ paragraph }}
      </text>
    </view>
  </view>
</template>
