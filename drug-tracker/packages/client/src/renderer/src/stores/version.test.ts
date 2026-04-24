import { describe, it, expect, vi, beforeEach } from 'vitest'
import { setActivePinia, createPinia } from 'pinia'
import { isVersionOutdated, useVersionStore } from './version'

// Mock window.electron and window.log
const mockAppVersion = vi.fn()
const mockLogWarn = vi.fn()

vi.stubGlobal('window', {
  electron: { appVersion: mockAppVersion },
  log: { info: vi.fn(), warn: mockLogWarn, error: vi.fn(), debug: vi.fn(), verbose: vi.fn() },
})

// Mock apiClient
const mockGet = vi.fn()
vi.mock('@/shared/composables/useApi', () => ({
  apiClient: { get: (...args: unknown[]) => mockGet(...args) },
}))

describe('isVersionOutdated', () => {
  it('相等版本 → false', () => {
    expect(isVersionOutdated('1.2.3', '1.2.3')).toBe(false)
  })

  it('当前版本更高 → false', () => {
    expect(isVersionOutdated('1.2.4', '1.2.3')).toBe(false)
  })

  it('当前版本更低 → true', () => {
    expect(isVersionOutdated('1.2.2', '1.2.3')).toBe(true)
  })

  it('主版本更高 → false', () => {
    expect(isVersionOutdated('2.0.0', '1.9.9')).toBe(false)
  })

  it('0.0.0 vs 0.0.1 → true', () => {
    expect(isVersionOutdated('0.0.0', '0.0.1')).toBe(true)
  })

  it('数值比较而非字符串比较：1.10.0 vs 1.2.0 → false', () => {
    expect(isVersionOutdated('1.10.0', '1.2.0')).toBe(false)
  })

  it('不等长版本号：1.0 vs 1.0.0 → false', () => {
    expect(isVersionOutdated('1.0', '1.0.0')).toBe(false)
  })
})

describe('useVersionStore', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    setActivePinia(createPinia())
  })

  it('版本 >= minVersion 时 isBlocked 为 false', async () => {
    mockAppVersion.mockResolvedValue('1.5.0')
    mockGet.mockResolvedValue({
      data: { data: { minVersion: '1.0.0', latestVersion: '1.5.0', downloadUrl: 'https://example.com' } },
    })

    const store = useVersionStore()
    await store.checkVersion()

    expect(store.isBlocked).toBe(false)
    expect(store.checked).toBe(true)
  })

  it('版本 < minVersion 时 isBlocked 为 true 且 downloadUrl 正确', async () => {
    mockAppVersion.mockResolvedValue('0.0.0')
    mockGet.mockResolvedValue({
      data: { data: { minVersion: '1.0.0', latestVersion: '1.2.0', downloadUrl: 'https://example.com/dl' } },
    })

    const store = useVersionStore()
    await store.checkVersion()

    expect(store.isBlocked).toBe(true)
    expect(store.downloadUrl).toBe('https://example.com/dl')
    expect(store.checked).toBe(true)
  })

  it('API 超时时 isBlocked 为 false（静默放行）', async () => {
    mockAppVersion.mockResolvedValue('1.0.0')
    mockGet.mockRejectedValue(new Error('timeout'))

    const store = useVersionStore()
    await store.checkVersion()

    expect(store.isBlocked).toBe(false)
    expect(store.checked).toBe(true)
    expect(mockLogWarn).toHaveBeenCalledWith('版本校验失败，静默降级')
  })

  it('API 返回错误时 isBlocked 为 false（静默放行）', async () => {
    mockAppVersion.mockResolvedValue('1.0.0')
    mockGet.mockRejectedValue(new Error('Network Error'))

    const store = useVersionStore()
    await store.checkVersion()

    expect(store.isBlocked).toBe(false)
    expect(store.checked).toBe(true)
  })
})
