import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { apiClient } from '@/shared/composables/useApi'
import type { ApiResponse } from '@drug-tracker/shared'

interface UserInfo {
  id: number
  username: string
  isVip: boolean
  vipExpireAt: string | null
}

interface LoginResponseData {
  token: string
  user: UserInfo
}

function parseJwtPayload(token: string): { userId: number; username: string; isVip: boolean; exp: number } | null {
  try {
    const base64Url = token.split('.')[1]
    const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/')
    const jsonPayload = new TextDecoder().decode(
      Uint8Array.from(atob(base64), c => c.charCodeAt(0))
    )
    return JSON.parse(jsonPayload)
  } catch {
    return null
  }
}

function isTokenExpired(token: string): boolean {
  const payload = parseJwtPayload(token)
  if (!payload?.exp) return true
  return payload.exp * 1000 < Date.now()
}

interface ActivateCdkResponseData {
  token: string
  isVip: boolean
  vipExpireAt: string
}

export const useAuthStore = defineStore('auth', () => {
  // state
  const token = ref<string | null>(null)
  const user = ref<UserInfo | null>(null)

  // 响应式时间源（每分钟更新，驱动 VIP 过期 computed 自动重算）
  // Date.now() 不是响应式的，computed 不会在午夜跨过过期时间时自动更新
  const currentTime = ref(Date.now())
  const _timer = setInterval(() => { currentTime.value = Date.now() }, 60000)
  // 防止 SSR / test 泄漏（若需要）
  void _timer

  // getters
  const isVip = computed(() => user.value?.isVip ?? false)
  const userId = computed(() => user.value?.id ?? null)
  const isAuthenticated = computed(() => !!token.value && !isTokenExpired(token.value))

  const vipExpireAt = computed(() => user.value?.vipExpireAt ?? null)

  const vipRemainingDays = computed(() => {
    if (!user.value?.vipExpireAt) return 0
    const diff = new Date(user.value.vipExpireAt).getTime() - currentTime.value
    return diff > 0 ? Math.floor(diff / 86400000) : 0
  })

  const isVipExpired = computed(() => {
    // 曾经是 VIP（有 vipExpireAt）但已过期
    if (!user.value?.vipExpireAt) return false
    return new Date(user.value.vipExpireAt).getTime() < currentTime.value
  })

  // UX 防呆：避免刚激活 1 天 CDK 显示"剩余 0 天"导致投诉
  const vipDisplayStatus = computed(() => {
    if (!user.value?.vipExpireAt || isVipExpired.value) return '已过期'
    const diff = new Date(user.value.vipExpireAt).getTime() - currentTime.value
    const days = Math.floor(diff / 86400000)
    if (days > 0) return `剩余 ${days} 天`
    return '剩余不足 1 天'
  })

  // actions
  async function login(username: string, password: string): Promise<void> {
    const response = await apiClient.post<ApiResponse<LoginResponseData>>('/api/auth/login', {
      username,
      password
    })
    token.value = response.data.data.token
    user.value = response.data.data.user
    await saveToStorage()
  }

  function setToken(newToken: string): void {
    token.value = newToken
  }

  async function activateCdk(cdkCode: string): Promise<void> {
    const response = await apiClient.post<ApiResponse<ActivateCdkResponseData>>(
      '/api/auth/activate-cdk',
      { cdkCode }
    )
    const data = response.data.data

    // 致命：必须用新 token 覆盖旧 token（旧 JWT payload 中 isVip=false）
    token.value = data.token
    if (user.value) {
      user.value = { ...user.value, isVip: data.isVip, vipExpireAt: data.vipExpireAt }
    }
    await saveToStorage()

    // 免费转 VIP 自动迁移本地模板到云端
    if (data.isVip) {
      const { useConfigStore } = await import('@/stores/config')
      const configStore = useConfigStore()
      configStore.migrateTemplateToCloud()  // fire-and-forget，不 await
    }
  }

  async function clearAuth(): Promise<void> {
    token.value = null
    user.value = null
    try {
      await window.electron.tokenStorage.clear()
    } catch {
      // Electron API 不可用时静默忽略
    }
  }

  async function saveToStorage(): Promise<void> {
    if (!token.value || !user.value) return
    try {
      const data = JSON.stringify({ token: token.value, user: user.value })
      await window.electron.tokenStorage.save(data)
    } catch {
      // Electron API 不可用时静默忽略
    }
  }

  async function loadFromStorage(): Promise<boolean> {
    try {
      const raw = await window.electron.tokenStorage.load()
      if (!raw) return false
      const parsed = JSON.parse(raw)
      if (isTokenExpired(parsed.token)) {
        await window.electron.tokenStorage.clear()
        return false
      }
      token.value = parsed.token
      user.value = parsed.user
      return true
    } catch {
      return false
    }
  }

  return {
    token, user, isVip, userId, isAuthenticated,
    vipExpireAt, vipRemainingDays, isVipExpired, vipDisplayStatus,
    login, setToken, activateCdk, clearAuth, loadFromStorage
  }
})
