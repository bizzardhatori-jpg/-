import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import JoinRoomCard from './JoinRoomCard.vue'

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
const mockToastError = vi.fn()
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    success: vi.fn(),
    error: mockToastError,
    info: vi.fn(),
  }),
}))

// Mock router
const mockReplace = vi.fn()
vi.mock('@/router', () => ({
  default: { replace: (...args: unknown[]) => mockReplace(...args) },
}))

// Mock useConfirmDialog
vi.mock('@/shared/composables/useConfirmDialog', () => ({
  useConfirmDialog: () => ({ confirm: vi.fn(() => Promise.resolve(false)) }),
}))

describe('JoinRoomCard.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  it('renders title and inputs', () => {
    const wrapper = mount(JoinRoomCard)
    expect(wrapper.text()).toContain('加入房间')
    const inputs = wrapper.findAll('input')
    expect(inputs.length).toBe(2)
  })

  it('shows error on invalid room ID submit', async () => {
    const wrapper = mount(JoinRoomCard)
    const inputs = wrapper.findAll('input')

    await inputs[0].setValue('12') // too short
    await inputs[1].setValue('1234')
    await wrapper.find('button').trigger('click')

    expect(wrapper.text()).toContain('房间号为4-6位数字')
  })

  it('shows error on invalid password submit', async () => {
    const wrapper = mount(JoinRoomCard)
    const inputs = wrapper.findAll('input')

    await inputs[0].setValue('1234')
    await inputs[1].setValue('12') // too short
    await wrapper.find('button').trigger('click')

    expect(wrapper.text()).toContain('密码为4-8位数字')
  })

  it('clears error on valid input submit', async () => {
    mockPost.mockResolvedValue({
      data: {
        data: { roomId: '1234', hostUsername: 'host', members: [] },
      },
    })

    const wrapper = mount(JoinRoomCard)
    const inputs = wrapper.findAll('input')

    // 先触发无效提交产生错误
    await inputs[0].setValue('12')
    await inputs[1].setValue('1234')
    await wrapper.find('button').trigger('click')
    expect(wrapper.text()).toContain('房间号为4-6位数字')

    // 改为有效值后提交
    await inputs[0].setValue('1234')
    await inputs[1].setValue('5678')
    await wrapper.find('button').trigger('click')
    await flushPromises()
    expect(wrapper.text()).not.toContain('房间号为4-6位数字')
  })

  it('shows toast when fields are empty', async () => {
    const wrapper = mount(JoinRoomCard)
    const button = wrapper.find('button')

    await button.trigger('click')

    expect(mockToastError).toHaveBeenCalledWith('请填写房间号和密码')
    expect(mockPost).not.toHaveBeenCalled()
  })

  it('calls API, updates store, emits socket, and navigates on success', async () => {
    mockPost.mockResolvedValue({
      data: {
        data: {
          roomId: '1234',
          hostUsername: 'host',
          members: [
            { userId: 100, username: 'host', isHost: true },
            { userId: 1, username: 'player1', isHost: false },
          ],
        },
      },
    })

    const wrapper = mount(JoinRoomCard)
    const inputs = wrapper.findAll('input')

    await inputs[0].setValue('1234')
    await inputs[1].setValue('5678')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    // 验证 API 调用
    expect(mockPost).toHaveBeenCalledWith('/api/rooms/join', {
      roomId: '1234',
      password: '5678',
    })

    // 验证 socket emit
    expect(mockSocket.value.emit).toHaveBeenCalledWith('room:join', { roomId: '1234' })

    // 验证路由跳转
    expect(mockReplace).toHaveBeenCalledWith('/battle')
  })

  it('shows error toast on API failure', async () => {
    mockPost.mockRejectedValue(new Error('房间密码错误'))

    const wrapper = mount(JoinRoomCard)
    const inputs = wrapper.findAll('input')

    await inputs[0].setValue('1234')
    await inputs[1].setValue('5678')
    await wrapper.find('button').trigger('click')
    await flushPromises()

    expect(mockToastError).toHaveBeenCalledWith('房间密码错误')
    expect(mockReplace).not.toHaveBeenCalled()
  })

  it('disables button while loading', async () => {
    // Make the API call hang
    mockPost.mockReturnValue(new Promise(() => {}))

    const wrapper = mount(JoinRoomCard)
    const inputs = wrapper.findAll('input')

    await inputs[0].setValue('1234')
    await inputs[1].setValue('5678')
    await wrapper.find('button').trigger('click')

    const button = wrapper.find('button')
    expect(button.attributes('disabled')).toBeDefined()
    expect(button.text()).toBe('加入中...')
  })

  it('has correct background style', () => {
    const wrapper = mount(JoinRoomCard)
    const card = wrapper.find('div')
    expect(card.attributes('style')).toContain('background: #161b22')
  })

  it('button has green background (#238636)', () => {
    const wrapper = mount(JoinRoomCard)
    const button = wrapper.find('button')
    expect(button.attributes('style')).toContain('background: #238636')
  })
})
