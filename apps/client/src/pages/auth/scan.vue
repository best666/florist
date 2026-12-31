<script setup lang="ts">
import { onLoad } from '@dcloudio/uni-app'
import { ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import PageHeader from '@/components/PageHeader.vue'
import { confirmWechatScanApi } from '@/api/auth'
import { TEXT } from '@/constants/ui-text'
import { ApiRequestError } from '@/utils/request'

const scene = ref('')
const confirming = ref(false)
const done = ref(false)
const errorText = ref('')

onLoad((options) => {
  const raw = (options as { scene?: string } | undefined)?.scene ?? ''
  scene.value = decodeURIComponent(raw)
})

function getLoginCode(): Promise<string> {
  return new Promise<string>((resolve, reject) => {
    uni.login({
      provider: 'weixin',
      success: (res) => {
        const code = (res as { code?: string }).code
        if (code) {
          resolve(code)
        }
        else {
          reject(new Error('no code'))
        }
      },
      fail: reject,
    })
  })
}

async function confirm(): Promise<void> {
  if (confirming.value || done.value) {
    return
  }
  confirming.value = true
  errorText.value = ''
  try {
    if (scene.value.length === 0) {
      errorText.value = TEXT.scan.expired
      return
    }
    const code = await getLoginCode()
    await confirmWechatScanApi(scene.value, code, { silent: true })
    done.value = true
    uni.showToast({ title: TEXT.scan.success, icon: 'none', duration: 2000 })
    setTimeout(() => {
      uni.switchTab({ url: '/pages/garden/index' })
    }, 2000)
  }
  catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) {
      errorText.value = TEXT.scan.expired
    }
    else {
      errorText.value = TEXT.scan.failed
    }
  }
  finally {
    confirming.value = false
  }
}
</script>

<template>
  <view class="page-shell" style="padding-top: env(safe-area-inset-top); padding-bottom: 24px">
    <!-- #ifdef H5 -->
    <PageHeader :title="TEXT.scan.navTitle" />
    <!-- #endif -->

    <view class="flex flex-col items-center pt-16">
      <view class="card-base flex w-full flex-col items-center gap-4 p-5">
        <text class="text-center text-15 text-text">{{ TEXT.scan.desc }}</text>

        <template v-if="done">
          <AppIcon name="check" :size="32" color="primary" />
          <text class="text-15 text-text">{{ TEXT.scan.success }}</text>
        </template>

        <template v-else>
          <text v-if="errorText" class="text-center text-13 text-alert">{{ errorText }}</text>
          <button class="btn-primary w-full" :disabled="confirming" @click="confirm">
            {{ confirming ? TEXT.scan.confirming : TEXT.scan.confirm }}
          </button>
        </template>
      </view>
    </view>
  </view>
</template>
