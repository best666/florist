<script setup lang="ts">
import { PlantStatus, type IFlower } from '@florist/contracts'
import { onHide, onPullDownRefresh, onShow, onUnload } from '@dcloudio/uni-app'
import { storeToRefs } from 'pinia'
import { computed, ref, watch } from 'vue'
import { getH5ScanStatusApi, startH5ScanApi } from '@/api/auth'
import AppIcon from '@/components/AppIcon.vue'
import PlantCover from '@/components/PlantCover.vue'
import AddFlowerSheet from '@/components/sheets/AddFlowerSheet.vue'
import IdentifySheet from '@/components/sheets/IdentifySheet.vue'
import { PLANT_STATUS_LABELS, TEXT } from '@/constants/ui-text'
import { useAuthStore, useFlowersStore } from '@/store'
import { resolveMediaUrl } from '@/utils/env'
import type { FlowerFormDraft } from '@/utils/flower-form'
import { errorMessage, showToast } from '@/utils/request'
import { formatWateredText, getGreeting, summarizeToday } from '@/utils/time'

type ActiveSheet = 'add' | 'identify' | null
type QrState = 'idle' | 'loading' | 'ready' | 'failed' | 'expired'

const authStore = useAuthStore()
const flowersStore = useFlowersStore()
const { isAuthenticated, user } = storeToRefs(authStore)
const { items, loaded, adviceWeather, adviceItems, adviceByFlowerId } = storeToRefs(flowersStore)

const loadingList = ref(false)
const listError = ref(false)
const adviceError = ref(false)

const loginBusy = ref(false)
const qrState = ref<QrState>('idle')
const qrImage = ref('')
const scene = ref('')
let pollTimer: ReturnType<typeof setInterval> | null = null

const activeSheet = ref<ActiveSheet>(null)
const addDraft = ref<FlowerFormDraft | null>(null)
const addPrefill = ref<{ name?: string, coverUrl?: string } | null>(null)

const greetingText = computed(() => {
  const base = getGreeting()
  const nickname = user.value?.nickname ?? ''
  return nickname.length > 0 ? `${base}，${nickname}` : base
})

const weatherLine = computed(() => {
  const weather = adviceWeather.value
  return weather ? `${weather.weatherText} ${weather.temperature}℃` : ''
})

const todaySummary = computed(() => summarizeToday(adviceItems.value))
const showEmpty = computed(() => !loadingList.value && !listError.value && loaded.value && items.value.length === 0)
const showGrid = computed(() => !loadingList.value && !listError.value && loaded.value && items.value.length > 0)
const avatarSrc = computed(() => resolveMediaUrl(user.value?.avatarUrl))

function cardStatus(flower: IFlower): PlantStatus {
  const advice = adviceByFlowerId.value[flower.id]
  return advice ? advice.status : flower.careStatus
}

function statusDotClass(status: PlantStatus): string {
  if (status === PlantStatus.Normal) {
    return 'bg-primary'
  }

  if (status === PlantStatus.Dormant) {
    return 'bg-text-secondary'
  }

  return 'bg-alert'
}

function cardActionLabel(flower: IFlower): string {
  return adviceByFlowerId.value[flower.id]?.actions?.[0]?.label ?? ''
}

async function fetchAdviceQuiet(): Promise<void> {
  if (flowersStore.items.length === 0) {
    adviceError.value = false
    return
  }
  try {
    await flowersStore.fetchAdvice({})
    adviceError.value = false
  }
  catch {
    adviceError.value = true
  }
}

async function loadGarden(): Promise<void> {
  if (!authStore.isAuthenticated) {
    return
  }
  if (!flowersStore.loaded) {
    loadingList.value = true
  }
  listError.value = false
  try {
    await flowersStore.fetchList()
    loadingList.value = false
    await fetchAdviceQuiet()
  }
  catch {
    loadingList.value = false
    if (!flowersStore.loaded || flowersStore.items.length === 0) {
      listError.value = true
    }
    adviceError.value = true
  }
}

async function refreshGarden(): Promise<void> {
  if (!authStore.isAuthenticated) {
    return
  }
  try {
    await flowersStore.fetchList()
    listError.value = false
    await fetchAdviceQuiet()
  }
  catch {
    if (flowersStore.items.length === 0) {
      listError.value = true
    }
    else {
      showToast(TEXT.common.refreshFailed)
    }
  }
}

function retryLoad(): void {
  void loadGarden()
}

async function retryAdvice(): Promise<void> {
  await fetchAdviceQuiet()
}

async function handlePullDownRefresh(): Promise<void> {
  try {
    await refreshGarden()
  }
  finally {
    uni.stopPullDownRefresh()
  }
}

onPullDownRefresh(() => {
  void handlePullDownRefresh()
})

// ---------------------------------------------------------------- 登录

async function loginWithWechat(): Promise<void> {
  if (loginBusy.value) {
    return
  }
  loginBusy.value = true
  try {
    const code = await new Promise<string>((resolve, reject) => {
      uni.login({
        provider: 'weixin',
        success: (res) => {
          const loginCode = (res as { code?: string }).code
          if (loginCode) {
            resolve(loginCode)
          }
          else {
            reject(new Error('no code'))
          }
        },
        fail: reject,
      })
    })
    await authStore.loginWechat(code)
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.login.wechatLoginFailed))
  }
  finally {
    loginBusy.value = false
  }
}

function stopPolling(): void {
  if (pollTimer !== null) {
    clearInterval(pollTimer)
    pollTimer = null
  }
}

async function startH5Scan(): Promise<void> {
  stopPolling()
  qrState.value = 'loading'
  qrImage.value = ''
  scene.value = ''
  try {
    const res = await startH5ScanApi({ silent: true })
    scene.value = res.scene
    qrImage.value = res.qrBase64
    qrState.value = 'ready'
    startPolling()
  }
  catch {
    qrState.value = 'failed'
  }
}

function startPolling(): void {
  stopPolling()
  pollTimer = setInterval(() => {
    void pollOnce()
  }, 3000)
}

async function pollOnce(): Promise<void> {
  if (scene.value.length === 0) {
    stopPolling()
    return
  }
  try {
    const status = await getH5ScanStatusApi(scene.value, { silent: true })
    if (status.status === 'confirmed') {
      stopPolling()
      authStore.applySession({ token: status.token, user: status.user })
    }
    else if (status.status === 'expired') {
      stopPolling()
      qrState.value = 'expired'
    }
  }
  catch {
    // 网络抖动：继续轮询
  }
}

function refreshQr(): void {
  void startH5Scan()
}

// ---------------------------------------------------------------- 弹层与跳转

function goMine(): void {
  uni.switchTab({ url: '/pages/mine/index' })
}

function goFlower(flowerId: string): void {
  uni.navigateTo({ url: `/pages/flower/index?id=${encodeURIComponent(flowerId)}` })
}

function openAdd(): void {
  addDraft.value = null
  addPrefill.value = null
  activeSheet.value = 'add'
}

function closeSheets(): void {
  activeSheet.value = null
  addDraft.value = null
  addPrefill.value = null
}

function onAddVisible(value: boolean): void {
  if (!value) {
    closeSheets()
  }
}

function onIdentifyVisible(value: boolean): void {
  if (!value) {
    closeSheets()
  }
}

function onSwitchIdentify(draft: FlowerFormDraft): void {
  addDraft.value = draft
  activeSheet.value = 'identify'
}

function onIdentifyManual(): void {
  activeSheet.value = 'add'
}

function onIdentifyUse(payload: { speciesName: string, coverUrl: string }): void {
  addPrefill.value = { name: payload.speciesName, coverUrl: payload.coverUrl }
  activeSheet.value = 'add'
}

function onAddSuccess(): void {
  closeSheets()
  showToast(TEXT.common.saved)
}

// ---------------------------------------------------------------- 生命周期

function enterLoggedIn(): void {
  stopPolling()
  qrState.value = 'idle'
  qrImage.value = ''
  scene.value = ''
  void loadGarden()
}

onShow(() => {
  if (authStore.isAuthenticated) {
    if (!flowersStore.loaded) {
      void loadGarden()
    }
    else {
      void refreshGarden()
    }
    return
  }
  // #ifdef H5
  if (qrState.value === 'ready' && scene.value.length > 0) {
    startPolling()
  }
  else if (qrState.value === 'idle') {
    void startH5Scan()
  }
  // #endif
})

onHide(() => {
  stopPolling()
})

onUnload(() => {
  stopPolling()
})

watch(isAuthenticated, (value) => {
  if (value) {
    enterLoggedIn()
  }
  else {
    stopPolling()
    listError.value = false
    loadingList.value = false
    adviceError.value = false
    // #ifdef H5
    qrState.value = 'idle'
    void startH5Scan()
    // #endif
  }
})
</script>

<template>
  <view class="page-shell pb-24" style="padding-top: env(safe-area-inset-top)">
    <!-- 未登录：登录引导 -->
    <view v-if="!isAuthenticated" class="flex min-h-70vh flex-col items-center justify-center">
      <view class="card-base flex w-full flex-col items-center gap-3 p-5">
        <text class="text-17 font-semibold text-text">{{ TEXT.login.title }}</text>
        <text class="text-center text-13 text-text-secondary">{{ TEXT.login.desc }}</text>

        <!-- #ifdef MP-WEIXIN -->
        <button class="btn-primary mt-2 w-full" :disabled="loginBusy" @click="loginWithWechat">
          {{ loginBusy ? TEXT.login.loggingIn : TEXT.login.wechatLogin }}
        </button>
        <!-- #endif -->

        <!-- #ifdef H5 -->
        <text class="mt-1 text-center text-13 text-text-secondary">{{ TEXT.login.h5ScanDesc }}</text>
        <view class="flex h-200px w-200px items-center justify-center overflow-hidden rounded-control bg-divider">
          <image
            v-if="qrState === 'ready' && qrImage"
            class="h-full w-full"
            :src="qrImage"
            mode="aspectFit"
            :alt="TEXT.login.h5ScanDesc"
          />
          <text v-else-if="qrState === 'failed'" class="px-3 text-center text-13 text-text-secondary">
            {{ TEXT.login.qrFailed }}
          </text>
          <text v-else-if="qrState === 'expired'" class="px-3 text-center text-13 text-text-secondary">
            {{ TEXT.login.qrExpired }}
          </text>
        </view>
        <button
          v-if="qrState === 'failed' || qrState === 'expired'"
          class="btn-secondary px-4"
          @click="refreshQr"
        >
          {{ TEXT.login.refreshQr }}
        </button>
        <!-- #endif -->
      </view>
    </view>

    <!-- 已登录 -->
    <template v-else>
      <view class="flex items-start justify-between pt-3">
        <view class="flex min-w-0 flex-1 flex-col">
          <text class="text-20 font-semibold text-text">{{ greetingText }}</text>
          <text v-if="weatherLine" class="mt-1 text-13 text-text">{{ weatherLine }}</text>
        </view>
        <button class="icon-btn ml-2 bg-card" :aria-label="TEXT.garden.mineEntryLabel" @click="goMine">
          <image
            v-if="avatarSrc"
            class="h-full w-full rounded-tag"
            :src="avatarSrc"
            mode="aspectFill"
            :alt="user?.nickname || TEXT.garden.mineEntryLabel"
          />
          <AppIcon v-else name="user" :size="20" color="text" />
        </button>
      </view>

      <!-- 初始加载骨架 -->
      <view v-if="loadingList" class="mt-4 flex flex-col gap-4">
        <view class="skeleton h-64px w-full" />
        <view class="flex flex-wrap justify-between gap-y-3">
          <view v-for="i in 4" :key="i" class="skeleton" style="width: calc(50% - 6px); height: 180px" />
        </view>
      </view>

      <!-- 加载失败 -->
      <view v-else-if="listError" class="mt-16 flex flex-col items-center gap-3">
        <text class="text-center text-15 text-text">{{ TEXT.garden.loadFailed }}</text>
        <button class="btn-secondary px-5" @click="retryLoad">{{ TEXT.common.retry }}</button>
      </view>

      <!-- 空花园 -->
      <view v-else-if="showEmpty" class="mt-16 flex flex-col items-center gap-3">
        <AppIcon name="leaf" :size="48" color="text" />
        <text class="text-center text-15 text-text">{{ TEXT.garden.empty }}</text>
        <button class="btn-primary px-5" @click="openAdd">{{ TEXT.garden.add }}</button>
      </view>

      <!-- 成功 -->
      <template v-else-if="showGrid">
        <view class="card-base mt-4 flex flex-col gap-1 p-4">
          <text class="text-13 font-medium text-text-secondary">{{ TEXT.garden.todayTitle }}</text>
          <view class="flex items-center justify-between gap-2">
            <text class="flex-1 text-17 font-semibold text-text">{{ todaySummary }}</text>
            <button v-if="adviceError" class="btn-text text-13" @click="retryAdvice">{{ TEXT.common.retry }}</button>
          </view>
          <text v-if="adviceError" class="text-13 text-text">{{ TEXT.garden.adviceFailed }}</text>
        </view>

        <view class="mt-4 flex flex-wrap justify-between gap-y-3">
          <button
            v-for="flower in items"
            :key="flower.id"
            class="card-base block overflow-hidden text-left"
            style="width: calc(50% - 6px)"
            hover-class="press-active"
            @click="goFlower(flower.id)"
          >
            <PlantCover :url="flower.coverUrl" :alt="flower.nickname" rounded="none" :leaf-size="32" />
            <view class="flex flex-col gap-1 p-3">
              <view class="flex items-center justify-between gap-2">
                <text class="ellipsis min-w-0 flex-1 text-15 font-medium text-text">{{ flower.nickname }}</text>
                <view
                  class="h-8px w-8px flex-none rounded-tag"
                  :class="statusDotClass(cardStatus(flower))"
                  :aria-label="PLANT_STATUS_LABELS[cardStatus(flower)]"
                />
              </view>
              <view v-if="cardActionLabel(flower)" class="max-w-full self-start rounded-tag bg-primary-soft px-2">
                <text class="ellipsis block text-12 font-medium text-primary">{{ cardActionLabel(flower) }}</text>
              </view>
              <text class="text-12 text-text-secondary">{{ formatWateredText(flower.lastWateredAt) }}</text>
            </view>
          </button>
        </view>

        <view v-if="adviceWeather" class="mt-5 flex justify-center">
          <text class="text-12 text-text">{{ TEXT.garden.weatherSource }}</text>
        </view>
      </template>

      <button
        class="fixed right-16px z-10 flex h-48px w-48px items-center justify-center rounded-control bg-primary shadow-card active:opacity-75"
        style="bottom: calc(env(safe-area-inset-bottom) + 72px)"
        :aria-label="TEXT.garden.add"
        @click="openAdd"
      >
        <AppIcon name="plus" :size="24" color="card" />
      </button>
    </template>

    <AddFlowerSheet
      :visible="activeSheet === 'add'"
      mode="create"
      :draft="addDraft"
      :prefill="addPrefill"
      @update:visible="onAddVisible"
      @switch-identify="onSwitchIdentify"
      @success="onAddSuccess"
    />
    <IdentifySheet
      :visible="activeSheet === 'identify'"
      @update:visible="onIdentifyVisible"
      @use="onIdentifyUse"
      @manual="onIdentifyManual"
    />
  </view>
</template>
