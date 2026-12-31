import type { AuthSession, IUser } from '@florist/contracts'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { loginWechatApi } from '@/api/auth'
import { getMeApi } from '@/api/users'
import { setUnauthorizedHandler } from '@/utils/request'
import { clearAuthStorage, getStoredToken, getStoredUser, setStoredToken, setStoredUser } from '@/utils/storage'
import { useFlowersStore } from './flowers'
import { useRecordsStore } from './records'

export const useAuthStore = defineStore('auth', () => {
  const token = ref<string>(getStoredToken())
  const user = ref<IUser | null>(getStoredUser())
  const isAuthenticated = computed(() => token.value.length > 0)

  function applySession(session: AuthSession): void {
    token.value = session.token
    user.value = session.user
    setStoredToken(session.token)
    setStoredUser(session.user)
  }

  function setUser(next: IUser): void {
    user.value = next
    setStoredUser(next)
  }

  async function loginWechat(code: string): Promise<void> {
    const session = await loginWechatApi(code)
    applySession(session)
  }

  async function fetchMe(): Promise<void> {
    const res = await getMeApi({ silent: true })
    setUser(res.user)
  }

  function logout(): void {
    token.value = ''
    user.value = null
    clearAuthStorage()
    useFlowersStore().resetAfterLogout()
    useRecordsStore().clearAll()
  }

  /** 401：清登录态并回首页登录引导（request 层已提示「登录已过期，请重新登录」）。 */
  function handleUnauthorized(): void {
    token.value = ''
    user.value = null
    useFlowersStore().resetAfterLogout()
    useRecordsStore().clearAll()
    const pages = getCurrentPages()
    const current = pages[pages.length - 1] as { route?: string } | undefined
    const route = current?.route
    if (route && route !== 'pages/garden/index') {
      uni.switchTab({ url: '/pages/garden/index' })
    }
  }

  setUnauthorizedHandler(handleUnauthorized)

  return {
    token,
    user,
    isAuthenticated,
    applySession,
    setUser,
    loginWechat,
    fetchMe,
    logout,
    handleUnauthorized,
  }
})
