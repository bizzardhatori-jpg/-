import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import VipBanner from './VipBanner.vue'

// Mock auth store with reactive-like behavior
let mockIsVipExpired = false
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    get isVipExpired() { return mockIsVipExpired }
  })
}))

describe('VipBanner.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockIsVipExpired = false
  })

  it('does not render when VIP is not expired', () => {
    mockIsVipExpired = false
    const wrapper = mount(VipBanner)
    expect(wrapper.text()).toBe('')
  })

  it('renders warning banner when VIP is expired', () => {
    mockIsVipExpired = true
    const wrapper = mount(VipBanner)

    expect(wrapper.text()).toContain('VIP 已过期，请续费')
    expect(wrapper.text()).toContain('立即激活')
  })

  it('has correct styles on banner', () => {
    mockIsVipExpired = true
    const wrapper = mount(VipBanner)

    const banner = wrapper.find('div')
    expect(banner.attributes('style')).toContain('background: #FFF2F0')
    expect(banner.attributes('style')).toContain('border: 1px solid #FFCCC7')
  })

  it('emits activate-click when button is clicked', async () => {
    mockIsVipExpired = true
    const wrapper = mount(VipBanner)

    await wrapper.find('button').trigger('click')

    expect(wrapper.emitted('activate-click')).toHaveLength(1)
  })
})
