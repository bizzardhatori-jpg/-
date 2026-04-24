import { ref } from 'vue'
import { defineStore } from 'pinia'
import { apiClient } from '@/shared/composables/useApi'

interface VersionData {
  minVersion: string
  latestVersion: string
  downloadUrl: string
}

/**
 * 版本号过期检测：current < minRequired 返回 true
 * 使用 parseInt 逐段数值比较，支持任意长度版本号
 */
export function isVersionOutdated(current: string, minRequired: string): boolean {
  const cParts = current.split('.').map((v) => parseInt(v, 10) || 0)
  const mParts = minRequired.split('.').map((v) => parseInt(v, 10) || 0)

  for (let i = 0; i < Math.max(cParts.length, mParts.length); i++) {
    const c = cParts[i] || 0
    const m = mParts[i] || 0
    if (c < m) return true
    if (c > m) return false
  }
  return false
}

export const useVersionStore = defineStore('version', () => {
  const isBlocked = ref(false)
  const downloadUrl = ref('')
  const checked = ref(false)

  async function checkVersion(): Promise<void> {
    try {
      const clientVersion = await window.electron.appVersion()

      const controller = new AbortController()
      const timer = setTimeout(() => controller.abort(), 3000)

      const res = await apiClient.get('/api/version', {
        params: { _t: Date.now() },
        signal: controller.signal,
      })
      clearTimeout(timer)

      const data: VersionData = res.data.data
      if (isVersionOutdated(clientVersion, data.minVersion)) {
        isBlocked.value = true
        downloadUrl.value = data.downloadUrl
        window.log?.warn(
          `版本过低: 本地=${clientVersion}, 最低要求=${data.minVersion}`,
        )
      }
    } catch {
      window.log?.warn('版本校验失败，静默降级')
    } finally {
      checked.value = true
    }
  }

  return { isBlocked, downloadUrl, checked, checkVersion }
})
