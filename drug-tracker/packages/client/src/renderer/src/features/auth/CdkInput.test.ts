import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import CdkInput from './CdkInput.vue'

// Mock useToast
const mockToastSuccess = vi.fn()
const mockToastError = vi.fn()
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    success: mockToastSuccess,
    error: mockToastError,
    info: vi.fn()
  })
}))

// Mock auth store
const mockActivateCdk = vi.fn()
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    activateCdk: mockActivateCdk
  })
}))

describe('CdkInput.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders input and activate button', () => {
    const wrapper = mount(CdkInput)
    const input = wrapper.find('input')
    expect(input.exists()).toBe(true)
    expect(input.attributes('placeholder')).toBe('请输入卡密')
    const button = wrapper.find('button[type="submit"]')
    expect(button.exists()).toBe(true)
    expect(button.text()).toBe('激活')
  })

  it('shows validation error when submitting empty input', async () => {
    const wrapper = mount(CdkInput)

    await wrapper.find('form').trigger('submit')

    expect(wrapper.text()).toContain('请输入卡密')
    expect(mockActivateCdk).not.toHaveBeenCalled()
  })

  it('calls activateCdk with sanitized code on success', async () => {
    mockActivateCdk.mockResolvedValue(undefined)
    const wrapper = mount(CdkInput)

    await wrapper.find('input').setValue('  abcd-1234-efgh-5678  ')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    // Should trim + uppercase
    expect(mockActivateCdk).toHaveBeenCalledWith('ABCD-1234-EFGH-5678')
    expect(mockToastSuccess).toHaveBeenCalledWith('VIP 激活成功')
  })

  it('clears input after successful activation', async () => {
    mockActivateCdk.mockResolvedValue(undefined)
    const wrapper = mount(CdkInput)

    const input = wrapper.find('input')
    await input.setValue('TEST-CODE')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect((input.element as HTMLInputElement).value).toBe('')
  })

  it('shows error toast and error state on activation failure', async () => {
    mockActivateCdk.mockRejectedValue(new Error('该卡密已被使用'))
    const wrapper = mount(CdkInput)

    await wrapper.find('input').setValue('USED-CODE')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockToastError).toHaveBeenCalledWith('该卡密已被使用')
    expect(wrapper.text()).toContain('该卡密已被使用')
    // Error border class should be applied
    expect(wrapper.find('input').classes()).toContain('border-[#f44336]')
  })

  it('disables button during submission with spinner', async () => {
    let resolveActivate: () => void
    mockActivateCdk.mockImplementation(() => new Promise<void>(r => { resolveActivate = r }))
    const wrapper = mount(CdkInput)

    await wrapper.find('input').setValue('SOME-CODE')
    await wrapper.find('form').trigger('submit')

    // Button should be disabled with spinner
    const button = wrapper.find('button[type="submit"]')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.find('.animate-spin').exists()).toBe(true)

    resolveActivate!()
    await flushPromises()

    // Button should be enabled again
    expect(button.attributes('disabled')).toBeUndefined()
    expect(button.text()).toBe('激活')
  })

  it('does not submit when already submitting', async () => {
    let resolveActivate: () => void
    mockActivateCdk.mockImplementation(() => new Promise<void>(r => { resolveActivate = r }))
    const wrapper = mount(CdkInput)

    await wrapper.find('input').setValue('CODE1')
    await wrapper.find('form').trigger('submit')
    // Try to submit again while first is in progress
    await wrapper.find('form').trigger('submit')

    expect(mockActivateCdk).toHaveBeenCalledTimes(1)

    resolveActivate!()
    await flushPromises()
  })
})
