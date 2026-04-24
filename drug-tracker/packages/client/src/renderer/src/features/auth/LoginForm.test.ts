import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import LoginForm from './LoginForm.vue'

// Mock router
const mockReplace = vi.fn()
vi.mock('vue-router', () => ({
  useRouter: () => ({
    replace: mockReplace
  })
}))

// Mock useToast
const mockToastError = vi.fn()
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: mockToastError,
    info: vi.fn()
  })
}))

// Mock auth store login
const mockLogin = vi.fn()
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    login: mockLogin
  })
}))

describe('LoginForm.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders username input, password input, and login button', () => {
    const wrapper = mount(LoginForm)
    const inputs = wrapper.findAll('input')
    expect(inputs.length).toBe(2)
    expect(inputs[0].attributes('type')).toBe('text')
    expect(inputs[1].attributes('type')).toBe('password')
    const button = wrapper.find('button[type="submit"]')
    expect(button.exists()).toBe(true)
    expect(button.text()).toBe('登录')
  })

  it('shows validation error for invalid username on blur', async () => {
    const wrapper = mount(LoginForm)
    const usernameInput = wrapper.findAll('input')[0]

    await usernameInput.setValue('ab')
    await usernameInput.trigger('blur')

    expect(wrapper.text()).toContain('账号仅支持字母和数字，4-20 位')
  })

  it('clears validation error for valid username on blur', async () => {
    const wrapper = mount(LoginForm)
    const usernameInput = wrapper.findAll('input')[0]

    // First trigger error
    await usernameInput.setValue('ab')
    await usernameInput.trigger('blur')
    expect(wrapper.text()).toContain('账号仅支持字母和数字，4-20 位')

    // Then fix it
    await usernameInput.setValue('player001')
    await usernameInput.trigger('blur')
    expect(wrapper.text()).not.toContain('账号仅支持字母和数字，4-20 位')
  })

  it('shows validation error for invalid password on blur', async () => {
    const wrapper = mount(LoginForm)
    const passwordInput = wrapper.findAll('input')[1]

    await passwordInput.setValue('abc')
    await passwordInput.trigger('blur')

    expect(wrapper.text()).toContain('密码长度 6-20 位')
  })

  it('does not submit with invalid form', async () => {
    const wrapper = mount(LoginForm)

    await wrapper.find('form').trigger('submit')

    expect(mockLogin).not.toHaveBeenCalled()
  })

  it('calls authStore.login and router.replace on successful submit', async () => {
    mockLogin.mockResolvedValue(undefined)
    const wrapper = mount(LoginForm)

    await wrapper.findAll('input')[0].setValue('player001')
    await wrapper.findAll('input')[1].setValue('abc123')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockLogin).toHaveBeenCalledWith('player001', 'abc123')
    expect(mockReplace).toHaveBeenCalledWith('/lobby')
  })

  it('shows toast error on login failure', async () => {
    mockLogin.mockRejectedValue({ message: '账号或密码错误' })
    const wrapper = mount(LoginForm)

    await wrapper.findAll('input')[0].setValue('player001')
    await wrapper.findAll('input')[1].setValue('abc123')
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockToastError).toHaveBeenCalledWith('账号或密码错误')
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('disables button during submission', async () => {
    let resolveLogin: () => void
    mockLogin.mockImplementation(() => new Promise<void>(r => { resolveLogin = r }))
    const wrapper = mount(LoginForm)

    await wrapper.findAll('input')[0].setValue('player001')
    await wrapper.findAll('input')[1].setValue('abc123')
    await wrapper.find('form').trigger('submit')

    // Button should be disabled during submission
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeDefined()

    // Resolve the login
    resolveLogin!()
    await flushPromises()

    // Button should be enabled again
    expect(wrapper.find('button[type="submit"]').attributes('disabled')).toBeUndefined()
  })

  it('supports Enter key submission via form submit', async () => {
    mockLogin.mockResolvedValue(undefined)
    const wrapper = mount(LoginForm)

    await wrapper.findAll('input')[0].setValue('player001')
    await wrapper.findAll('input')[1].setValue('abc123')

    // Submit form (Enter key triggers form submit.prevent)
    await wrapper.find('form').trigger('submit')
    await flushPromises()

    expect(mockLogin).toHaveBeenCalledWith('player001', 'abc123')
  })

  it('rejects username with special characters', async () => {
    const wrapper = mount(LoginForm)
    const usernameInput = wrapper.findAll('input')[0]

    await usernameInput.setValue('user@name')
    await usernameInput.trigger('blur')

    expect(wrapper.text()).toContain('账号仅支持字母和数字，4-20 位')
  })

  it('rejects password that is too long', async () => {
    const wrapper = mount(LoginForm)
    const passwordInput = wrapper.findAll('input')[1]

    await passwordInput.setValue('a'.repeat(21))
    await passwordInput.trigger('blur')

    expect(wrapper.text()).toContain('密码长度 6-20 位')
  })
})
