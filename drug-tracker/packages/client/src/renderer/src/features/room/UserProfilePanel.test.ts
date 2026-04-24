import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import UserProfilePanel from './UserProfilePanel.vue'

// Mock auth store
let mockUser: { username: string; isVip: boolean; vipExpireAt: string | null } | null = null
let mockIsVip = false
let mockIsVipExpired = false
let mockVipDisplayStatus = '已过期'

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get user() { return mockUser },
    get isVip() { return mockIsVip },
    get isVipExpired() { return mockIsVipExpired },
    get vipDisplayStatus() { return mockVipDisplayStatus }
  })
}))

// Mock VipStatusBadge to simplify testing
vi.mock('@/shared/components/VipStatusBadge.vue', () => ({
  default: {
    name: 'VipStatusBadge',
    template: '<span data-testid="vip-badge">VIP Badge</span>'
  }
}))

describe('UserProfilePanel.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockUser = { username: '测试用户', isVip: true, vipExpireAt: '2026-12-31' }
    mockIsVip = true
    mockIsVipExpired = false
    mockVipDisplayStatus = '剩余 30 天'
  })

  it('displays username from auth store', () => {
    const wrapper = mount(UserProfilePanel)
    expect(wrapper.text()).toContain('测试用户')
  })

  it('displays first letter initial as avatar', () => {
    const wrapper = mount(UserProfilePanel)
    // 中文字符的第一个字符
    expect(wrapper.text()).toContain('测')
  })

  it('displays "未知用户" when no user', () => {
    mockUser = null
    const wrapper = mount(UserProfilePanel)
    expect(wrapper.text()).toContain('未知用户')
  })

  it('shows "?" initial when no username', () => {
    mockUser = null
    const wrapper = mount(UserProfilePanel)
    expect(wrapper.text()).toContain('?')
  })

  it('renders VipStatusBadge component', () => {
    const wrapper = mount(UserProfilePanel)
    expect(wrapper.find('[data-testid="vip-badge"]').exists()).toBe(true)
  })

  it('has correct avatar background color', () => {
    const wrapper = mount(UserProfilePanel)
    // 头像圆圈是带 style 的 div（第二个 div，在根 div 内部）
    const avatar = wrapper.find('.rounded-full')
    expect(avatar.attributes('style')).toContain('background: #161b22')
  })
})
