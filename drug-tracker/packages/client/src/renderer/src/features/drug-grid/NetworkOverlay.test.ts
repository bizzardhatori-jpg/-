import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import NetworkOverlay from './NetworkOverlay.vue'

const mockIsSyncing = ref(false)

vi.mock('@/stores/drugGrid', () => ({
  useDrugGridStore: () => ({
    get isSyncing() { return mockIsSyncing.value },
  }),
}))

const mockConnectionStatus = ref<'connected' | 'disconnected' | 'reconnecting'>('connected')

vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    connectionStatus: mockConnectionStatus,
  }),
}))

// Mock window.electron.tokenStorage
Object.defineProperty(globalThis, 'window', {
  value: {
    electron: {
      tokenStorage: { save: vi.fn(), load: vi.fn(), clear: vi.fn() },
    },
  },
  writable: true,
})

describe('NetworkOverlay.vue', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    setActivePinia(createPinia())
    mockConnectionStatus.value = 'connected'
    mockIsSyncing.value = false
  })

  afterEach(() => {
    wrapper?.unmount()
  })

  function mountOverlay() {
    wrapper = mount(NetworkOverlay)
    return wrapper
  }

  it('hides overlay when connected and not syncing', () => {
    const wrapper = mountOverlay()
    expect(wrapper.find('[data-testid="network-overlay"]').exists()).toBe(false)
  })

  it('shows overlay with reconnecting text when connectionStatus is reconnecting', () => {
    mockConnectionStatus.value = 'reconnecting'
    const wrapper = mountOverlay()
    const overlay = wrapper.find('[data-testid="network-overlay"]')
    expect(overlay.exists()).toBe(true)
    expect(overlay.text()).toContain('网络断开，正在重连')
  })

  it('shows overlay with reconnecting text when connectionStatus is disconnected', () => {
    mockConnectionStatus.value = 'disconnected'
    const wrapper = mountOverlay()
    const overlay = wrapper.find('[data-testid="network-overlay"]')
    expect(overlay.exists()).toBe(true)
    expect(overlay.text()).toContain('网络断开，正在重连')
  })

  it('shows overlay with syncing text when connected but isSyncing is true', () => {
    mockConnectionStatus.value = 'connected'
    mockIsSyncing.value = true
    const wrapper = mountOverlay()
    const overlay = wrapper.find('[data-testid="network-overlay"]')
    expect(overlay.exists()).toBe(true)
    expect(overlay.text()).toContain('正在同步数据')
  })

  it('overlay has z-50 class for proper stacking', () => {
    mockConnectionStatus.value = 'reconnecting'
    const wrapper = mountOverlay()
    const overlay = wrapper.find('[data-testid="network-overlay"]')
    expect(overlay.classes()).toContain('z-50')
  })

  it('overlay has bg-black/70 class for semi-transparent dark background', () => {
    mockConnectionStatus.value = 'reconnecting'
    const wrapper = mountOverlay()
    const overlay = wrapper.find('[data-testid="network-overlay"]')
    expect(overlay.classes()).toContain('bg-black/70')
  })
})
