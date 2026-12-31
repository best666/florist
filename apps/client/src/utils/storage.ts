import type { DailyAdviceItem, IUser, WeatherSnapshot } from '@florist/contracts'

const TOKEN_KEY = 'auth_token'
const USER_KEY = 'user'
const ADVICE_KEY = 'daily_advice'

export interface AdviceCache {
  date: string
  weather: WeatherSnapshot | null
  items: DailyAdviceItem[]
}

export function getStoredToken(): string {
  try {
    const value = uni.getStorageSync(TOKEN_KEY)
    return typeof value === 'string' ? value : ''
  }
  catch {
    return ''
  }
}

export function setStoredToken(token: string): void {
  try {
    if (token.length > 0) {
      uni.setStorageSync(TOKEN_KEY, token)
    }
    else {
      uni.removeStorageSync(TOKEN_KEY)
    }
  }
  catch {
    // 存储失败不影响内存态
  }
}

export function getStoredUser(): IUser | null {
  try {
    const value = uni.getStorageSync(USER_KEY)
    if (value && typeof value === 'object' && typeof (value as IUser).id === 'string') {
      return value as IUser
    }
    return null
  }
  catch {
    return null
  }
}

export function setStoredUser(user: IUser | null): void {
  try {
    if (user) {
      uni.setStorageSync(USER_KEY, user)
    }
    else {
      uni.removeStorageSync(USER_KEY)
    }
  }
  catch {
    // 存储失败不影响内存态
  }
}

export function getStoredAdvice(): AdviceCache | null {
  try {
    const value = uni.getStorageSync(ADVICE_KEY)
    if (value && typeof value === 'object' && typeof (value as AdviceCache).date === 'string' && Array.isArray((value as AdviceCache).items)) {
      return value as AdviceCache
    }
    return null
  }
  catch {
    return null
  }
}

export function setStoredAdvice(cache: AdviceCache | null): void {
  try {
    if (cache) {
      uni.setStorageSync(ADVICE_KEY, cache)
    }
    else {
      uni.removeStorageSync(ADVICE_KEY)
    }
  }
  catch {
    // 存储失败不影响内存态
  }
}

/** 退出登录 / 401 时清掉三项本地存储（含当日建议缓存，避免切换账号串数据）。 */
export function clearAuthStorage(): void {
  try {
    uni.removeStorageSync(TOKEN_KEY)
    uni.removeStorageSync(USER_KEY)
    uni.removeStorageSync(ADVICE_KEY)
  }
  catch {
    // ignore
  }
}
