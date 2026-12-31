<script setup lang="ts">
import { onShow } from '@dcloudio/uni-app'
import { storeToRefs } from 'pinia'
import { computed, ref } from 'vue'
import AppIcon from '@/components/AppIcon.vue'
import ConfirmSheet from '@/components/ConfirmSheet.vue'
import PageHeader from '@/components/PageHeader.vue'
import Sheet from '@/components/Sheet.vue'
import { updateMeApi } from '@/api/users'
import { TEXT } from '@/constants/ui-text'
import { useAuthStore, useFlowersStore } from '@/store'
import { resolveMediaUrl } from '@/utils/env'
import { ApiRequestError, errorMessage, showToast } from '@/utils/request'
import { validateCityName, validateOptionalNickname } from '@/utils/validate'

const authStore = useAuthStore()
const flowersStore = useFlowersStore()
const { isAuthenticated, user } = storeToRefs(authStore)

const pageState = ref<'loading' | 'ready' | 'error'>('loading')

const nicknameVisible = ref(false)
const nicknameInput = ref('')
const nicknameError = ref('')
const nicknameSaving = ref(false)

const cityVisible = ref(false)
const cityInput = ref('')
const cityError = ref('')
const citySaving = ref(false)

const logoutVisible = ref(false)

const avatarSrc = computed(() => resolveMediaUrl(user.value?.avatarUrl))
const displayNickname = computed(() => (user.value?.nickname && user.value.nickname.length > 0 ? user.value.nickname : TEXT.mine.defaultNickname))
const displayCity = computed(() => user.value?.cityName ?? TEXT.mine.cityNotSet)

function readInputValue(event: unknown): string {
  const detail = (event as { detail?: { value?: unknown } }).detail
  return typeof detail?.value === 'string' ? detail.value : ''
}

async function loadMe(): Promise<void> {
  if (!authStore.isAuthenticated) {
    return
  }
  if (!user.value) {
    pageState.value = 'loading'
  }
  try {
    await authStore.fetchMe()
    pageState.value = 'ready'
  }
  catch {
    if (!user.value) {
      pageState.value = 'error'
    }
  }
}

function retryLoad(): void {
  void loadMe()
}

function openNickname(): void {
  nicknameInput.value = user.value?.nickname ?? ''
  nicknameError.value = ''
  nicknameVisible.value = true
}

function onNicknameInput(event: unknown): void {
  nicknameInput.value = readInputValue(event)
  nicknameError.value = validateOptionalNickname(nicknameInput.value) ?? ''
}

async function saveNickname(): Promise<void> {
  if (nicknameSaving.value) {
    return
  }
  nicknameError.value = validateOptionalNickname(nicknameInput.value) ?? ''
  if (nicknameError.value) {
    return
  }
  nicknameSaving.value = true
  try {
    const res = await updateMeApi({ nickname: nicknameInput.value.trim() }, { silent: true })
    authStore.setUser(res.user)
    nicknameVisible.value = false
    showToast(TEXT.common.saved)
  }
  catch (error) {
    showToast(errorMessage(error, TEXT.common.saveFailed))
  }
  finally {
    nicknameSaving.value = false
  }
}

function openCity(): void {
  cityInput.value = user.value?.cityName ?? ''
  cityError.value = ''
  cityVisible.value = true
}

function onCityInput(event: unknown): void {
  cityInput.value = readInputValue(event)
  cityError.value = validateCityName(cityInput.value) ?? ''
}

async function saveCity(): Promise<void> {
  if (citySaving.value) {
    return
  }
  cityError.value = validateCityName(cityInput.value) ?? ''
  if (cityError.value) {
    return
  }
  citySaving.value = true
  try {
    const res = await updateMeApi({ cityName: cityInput.value.trim() }, { silent: true })
    authStore.setUser(res.user)
    cityVisible.value = false
    showToast(TEXT.mine.cityUpdated)
    // 清本地当日建议缓存并重新请求；服务端当日建议可能仍按旧城市，次日生效
    flowersStore.clearAdvice()
    try {
      await flowersStore.fetchAdvice({})
    }
    catch {
      // 静默：建议缓存已清，下次进入花园会重新拉取
    }
  }
  catch (error) {
    if (error instanceof ApiRequestError && error.code === 'CITY_NOT_FOUND') {
      cityError.value = TEXT.mine.cityNotFound
      return
    }
    showToast(errorMessage(error, TEXT.common.saveFailed))
  }
  finally {
    citySaving.value = false
  }
}

function goPrivacy(): void {
  uni.navigateTo({ url: '/pages/privacy/index' })
}

function goTerms(): void {
  uni.navigateTo({ url: '/pages/terms/index' })
}

function confirmLogout(): void {
  logoutVisible.value = false
  authStore.logout()
  uni.switchTab({ url: '/pages/garden/index' })
}

onShow(() => {
  if (!authStore.isAuthenticated) {
    uni.switchTab({ url: '/pages/garden/index' })
    return
  }
  void loadMe()
})
</script>

<template>
  <view class="page-shell" style="padding-top: env(safe-area-inset-top); padding-bottom: 24px">
    <!-- #ifdef H5 -->
    <PageHeader :title="TEXT.mine.navTitle" />
    <!-- #endif -->

    <!-- 加载骨架 -->
    <view v-if="pageState === 'loading'" class="flex flex-col gap-3 pt-3">
      <view class="skeleton h-72px w-full" />
      <view class="skeleton h-104px w-full" />
      <view class="skeleton h-48px w-full" />
    </view>

    <!-- 加载失败 -->
    <view v-else-if="pageState === 'error'" class="mt-16 flex flex-col items-center gap-3">
      <text class="text-15 text-text">{{ TEXT.common.loadFailed }}</text>
      <button class="btn-secondary px-5" @click="retryLoad">{{ TEXT.common.retry }}</button>
    </view>

    <!-- 成功 -->
    <view v-else class="flex flex-col gap-3 pt-3">
      <button class="card-base flex items-center justify-between px-4 py-3" @click="openNickname">
        <view class="flex min-w-0 flex-1 items-center gap-3">
          <view class="flex h-56px w-56px flex-none items-center justify-center overflow-hidden rounded-tag bg-primary-soft">
            <image
              v-if="avatarSrc"
              class="h-full w-full"
              :src="avatarSrc"
              mode="aspectFill"
              :alt="displayNickname"
            />
            <AppIcon v-else name="user" :size="24" color="primary" />
          </view>
          <text class="ellipsis min-w-0 flex-1 text-left text-17 font-semibold text-text">{{ displayNickname }}</text>
        </view>
        <AppIcon name="chevron-right" :size="16" color="text" />
      </button>

      <view class="card-base flex flex-col">
        <button class="flex min-h-52px items-center justify-between border-b border-divider px-4" @click="openCity">
          <text class="text-15 text-text">{{ TEXT.mine.cityRow }}</text>
          <view class="flex items-center gap-1">
            <text class="text-15 text-text-secondary">{{ displayCity }}</text>
            <AppIcon name="chevron-right" :size="16" color="text" />
          </view>
        </button>
        <button class="flex min-h-52px items-center justify-between border-b border-divider px-4" @click="goPrivacy">
          <text class="text-15 text-text">{{ TEXT.mine.privacy }}</text>
          <AppIcon name="chevron-right" :size="16" color="text" />
        </button>
        <button class="flex min-h-52px items-center justify-between px-4" @click="goTerms">
          <text class="text-15 text-text">{{ TEXT.mine.terms }}</text>
          <AppIcon name="chevron-right" :size="16" color="text" />
        </button>
      </view>

      <button class="btn-danger mt-2 w-full" @click="logoutVisible = true">
        {{ TEXT.mine.logout }}
      </button>
    </view>

    <!-- 修改昵称 -->
    <Sheet :visible="nicknameVisible" :title="TEXT.mine.editNicknameTitle" @update:visible="nicknameVisible = $event">
      <view class="flex flex-col gap-3 pt-1">
        <input
          class="field-input"
          :value="nicknameInput"
          :placeholder="TEXT.mine.nicknamePlaceholder"
          :aria-label="TEXT.mine.editNicknameTitle"
          placeholder-class="placeholder-text"
          :maxlength="20"
          @input="onNicknameInput"
        />
        <text v-if="nicknameError" class="field-error">{{ nicknameError }}</text>
        <button class="btn-primary w-full" :disabled="nicknameSaving" @click="saveNickname">
          {{ nicknameSaving ? TEXT.common.saving : TEXT.common.save }}
        </button>
      </view>
    </Sheet>

    <!-- 设置城市 -->
    <Sheet :visible="cityVisible" :title="TEXT.mine.citySheetTitle" @update:visible="cityVisible = $event">
      <view class="flex flex-col gap-3 pt-1">
        <input
          class="field-input"
          :value="cityInput"
          :placeholder="TEXT.mine.cityPlaceholder"
          :aria-label="TEXT.mine.citySheetTitle"
          placeholder-class="placeholder-text"
          :maxlength="20"
          @input="onCityInput"
        />
        <text v-if="cityError" class="field-error">{{ cityError }}</text>
        <button class="btn-primary w-full" :disabled="citySaving" @click="saveCity">
          {{ citySaving ? TEXT.common.saving : TEXT.common.save }}
        </button>
      </view>
    </Sheet>

    <!-- 退出确认 -->
    <ConfirmSheet
      :visible="logoutVisible"
      :title="TEXT.mine.logoutTitle"
      :body="TEXT.mine.logoutBody"
      :confirm-text="TEXT.mine.logoutConfirm"
      :danger="false"
      @update:visible="logoutVisible = $event"
      @confirm="confirmLogout"
    />
  </view>
</template>
