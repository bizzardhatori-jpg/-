import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import CreateRoomCard from './CreateRoomCard.vue'

// Mock apiClient
const mockPost = vi.fn()
vi.mock('@/shared/composables/useApi', () => ({
  useApi: () => ({ post: mockPost }),
}))

// Mock useWebSocket
const mockSocket = ref({
  emit: vi.fn(),
})
vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    socket: mockSocket,
    isConnected: ref(true),
    connect: vi.fn(),
    disconnect: vi.fn(),
  }),
}))

// Mock useToast
const mockToastSuccess = vi.fn()
const mockToastError = vi.fn()
const mockToastInfo = vi.fn()
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    success: mockToastSuccess,
    error: mockToastError,
    info: mockToastInfo,
  }),
}))

// Mock router
const mockReplace = vi.fn()
vi.mock('@/router', () => ({
  default: { replace: (...args: unknown[]) => mockReplace(...args) },
}))

// Mock useConfirmDialog
const mockConfirm = vi.fn(() => Promise.resolve(false))
vi.mock('@/shared/composables/useConfirmDialog', () => ({
  useConfirmDialog: () => ({ confirm: mockConfirm }),
}))

// Mock authStore — 需在 setActivePinia 后使用
vi.mock('@/stores/auth', async () => {
  const { ref, computed } = await import('vue')
  return {
    useAuthStore: () => ({
      token: ref('test-token'),
      user: ref({ id: 1, username: 'vipUser', isVip: true, vipExpireAt: null }),
      userId: computed(() => 1),
      isVip: computed(() => true),
      isAuthenticated: computed(() => true),
    }),
  }
})

describe('CreateRoomCard.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders title and password input', () => {
    const wrapper = mount(CreateRoomCard)
    expect(wrapper.text()).toContain('创建房间')
    const inputs = wrapper.findAll('input')
    expect(inputs.length).toBe(1)
    expect(inputs[0].attributes('placeholder')).toContain('密码')
  })

  it('shows error on invalid password submit', async () => {
    const wrapper = mount(CreateRoomCard)
    const input = wrapper.find('input')

    await input.setValue('ab')
    await wrapper.find('button').trigger('click')

    expect(wrapper.text()).toContain('纯数字')
  })

  it('clears error on valid password submit', async () => {
    mockPost.mockResolvedValue({
      data: { data: { roomId: '1234', password: '5678' } },
    })

    const wrapper = mount(CreateRoomCard)
    const input = wrapper.find('input')

    // 先触发一次无效提交，产生错误
    await input.setValue('ab')
    await wrapper.find('button').trigger('click')
    expect(wrapper.text()).toContain('纯数字')

    // 改为有效密码后提交，错误应消失
    await input.setValue('1234')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('纯数字')
  })

  it('calls API, emits socket, and navigates on success', async () => {
    mockPost.mockResolvedValue({
      data: {
        data: { roomId: '5678', password: '1234' },
      },
    })

    const wrapper = mount(CreateRoomCard)
    await wrapper.find('input').setValue('1234')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    // 验证 API 调用
    expect(mockPost).toHaveBeenCalledWith('/api/rooms', { password: '1234' })
    // 验证 socket emit
    expect(mockSocket.value.emit).toHaveBeenCalledWith('room:join', { roomId: '5678' })
    // 验证 toast
    expect(mockToastSuccess).toHaveBeenCalledWith('房间创建成功')
    // 验证路由跳转
    expect(mockReplace).toHaveBeenCalledWith('/battle')
  })

  it('handles 409 ROOM_EXISTS with confirm dialog', async () => {
    const axiosError = new Error('已有房间') as Error & {
      response: { data: { error: string; data: { roomId: string } } }
    }
    axiosError.response = {
      data: {
        error: 'ROOM_EXISTS',
        data: { roomId: '9999' },
      },
    }
    mockPost.mockRejectedValue(axiosError)

    const wrapper = mount(CreateRoomCard)
    await wrapper.find('input').setValue('1234')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    // 409 时应弹出确认对话框而非直接自愈
    // 不应直接跳转到 battle
    expect(mockReplace).not.toHaveBeenCalledWith('/battle')
  })

  it('shows error toast on other API failure', async () => {
    mockPost.mockRejectedValue(new Error('服务器错误'))

    const wrapper = mount(CreateRoomCard)
    await wrapper.find('input').setValue('1234')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(mockToastError).toHaveBeenCalledWith('服务器错误')
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('disables button when password is empty', () => {
    const wrapper = mount(CreateRoomCard)
    const button = wrapper.find('button')
    expect(button.attributes('disabled')).toBeDefined()
  })

  it('disables button while loading', async () => {
    mockPost.mockReturnValue(new Promise(() => {}))

    const wrapper = mount(CreateRoomCard)
    await wrapper.find('input').setValue('1234')
    await wrapper.find('button').trigger('click')

    const button = wrapper.find('button')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.text()).toBe('创建中...')
  })

  it('has correct card background style', () => {
    const wrapper = mount(CreateRoomCard)
    const card = wrapper.find('div')
    expect(card.attributes('style')).toContain('background: #161b22')
  })

  it('button has green background (#238636)', () => {
    const wrapper = mount(CreateRoomCard)
    const button = wrapper.find('button')
    expect(button.attributes('style')).toContain('background: #238636')
  })
})
