import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import LobbyPage from './LobbyPage.vue'

// Mock useWebSocket
const mockConnect = vi.fn()
const mockDisconnect = vi.fn()
const mockIsConnected = ref(true)

vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    isConnected: mockIsConnected,
    connect: mockConnect,
    disconnect: mockDisconnect
  })
}))

// Mock auth store
let mockIsVip = true
let mockIsVipExpired = false

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get isVip() { return mockIsVip },
    get isVipExpired() { return mockIsVipExpired },
    user: { username: 'TestUser', isVip: true, vipExpireAt: '2026-12-31' }
  })
}))

// Mock child components to simplify
vi.mock('./UserProfilePanel.vue', () => ({
  default: { name: 'UserProfilePanel', template: '<div data-testid="profile-panel">Profile</div>' }
}))
vi.mock('@/shared/components/VipBanner.vue', () => ({
  default: { name: 'VipBanner', template: '<div data-testid="vip-banner">VipBanner</div>' }
}))
vi.mock('@/features/auth/CdkInput.vue', () => ({
  default: { name: 'CdkInput', template: '<div data-testid="cdk-input">CdkInput</div>' }
}))
vi.mock('@/shared/components/LoadingSpinner.vue', () => ({
  default: {
    name: 'LoadingSpinner',
    props: ['message'],
    template: '<div data-testid="loading-spinner">{{ message }}</div>'
  }
}))

describe('LobbyPage.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockIsConnected.value = true
    mockIsVip = true
    mockIsVipExpired = false
  })

  it('shows LoadingSpinner when not connected', () => {
    mockIsConnected.value = false
    const wrapper = mount(LobbyPage)
    expect(wrapper.find('[data-testid="loading-spinner"]').exists()).toBe(true)
    expect(wrapper.text()).toContain('正在连接服务器...')
  })

  it('shows two-column layout when connected', () => {
    const wrapper = mount(LobbyPage)
    expect(wrapper.find('[data-testid="loading-spinner"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="profile-panel"]').exists()).toBe(true)
  })

  it('renders UserProfilePanel in left sidebar', () => {
    const wrapper = mount(LobbyPage)
    const aside = wrapper.find('aside')
    expect(aside.exists()).toBe(true)
    expect(aside.find('[data-testid="profile-panel"]').exists()).toBe(true)
  })

  it('renders both room cards when user is VIP', () => {
    const wrapper = mount(LobbyPage)
    const cards = wrapper.findAll('main > div')
    expect(cards.length).toBe(2)
    expect(wrapper.text()).toContain('加入房间')
    expect(wrapper.text()).toContain('创建房间')
  })

  it('shows locked create room card when user is not VIP', () => {
    mockIsVip = false
    const wrapper = mount(LobbyPage)
    expect(wrapper.text()).toContain('加入房间')
    // 非VIP 看到锁定态的创建房间卡片，而非完全隐藏
    expect(wrapper.text()).toContain('创建房间')
    expect(wrapper.text()).toContain('需要 VIP 权限')
  })

  it('calls connect on mount', () => {
    mount(LobbyPage)
    expect(mockConnect).toHaveBeenCalledTimes(1)
  })

  it('has correct background color', () => {
    const wrapper = mount(LobbyPage)
    const mainDiv = wrapper.find('div.flex.h-screen')
    expect(mainDiv.attributes('style')).toContain('background: #0d1117')
  })
})
