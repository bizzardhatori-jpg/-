import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import ControlBar from './ControlBar.vue'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

// Mock useConfirmDialog
const mockConfirm = vi.fn()
vi.mock('@/shared/composables/useConfirmDialog', () => ({
  useConfirmDialog: () => ({
    isOpen: ref(false),
    options: ref({}),
    confirm: mockConfirm,
    handleConfirm: vi.fn(),
    handleCancel: vi.fn(),
  }),
}))

// Mock useWebSocket
const mockSocket = { emit: vi.fn() }
vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    socket: ref(mockSocket),
    isConnected: ref(true),
    latency: ref(0),
    connectionStatus: ref('connected'),
    connect: vi.fn(),
    disconnect: vi.fn(),
  }),
}))

// Mock roomStore
const mockIsCurrentUserHost = ref(true)
vi.mock('@/stores/room', () => ({
  useRoomStore: () => ({
    get isCurrentUserHost() { return mockIsCurrentUserHost.value },
    roomId: 'test-room-123',
  }),
}))

// Mock useOperationLog
vi.mock('./useOperationLog', () => ({
  useOperationLog: () => ({
    logs: ref([]),
    addLog: vi.fn(),
    clearLogs: vi.fn(),
  }),
}))

// Mock useRoundReset
const mockIsResetting = ref(false)
vi.mock('./useRoundReset', () => ({
  useRoundReset: () => ({
    isResetting: mockIsResetting,
    startReset: () => { mockIsResetting.value = true },
    endReset: () => { mockIsResetting.value = false },
  }),
}))

describe('ControlBar.vue', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    setActivePinia(createPinia())
    mockIsCurrentUserHost.value = true
    mockIsResetting.value = false
    mockConfirm.mockClear()
    mockSocket.emit.mockClear()
    vi.useFakeTimers()
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
  })

  function mountComponent() {
    wrapper = mount(ControlBar)
    return wrapper
  }

  it('渲染包含 OperationLog 组件', () => {
    const wrapper = mountComponent()
    expect(wrapper.find('[data-testid="operation-log"]').exists()).toBe(true)
  })

  it('渲染"开启新局"按钮', () => {
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')
    expect(btn.exists()).toBe(true)
    expect(btn.text()).toBe('开启新局')
  })

  it('房主点击按钮 → 调用 confirm 弹窗（验证传参）', async () => {
    mockConfirm.mockResolvedValue(false)
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')

    await btn.trigger('click')

    expect(mockConfirm).toHaveBeenCalledWith({
      title: '开启新局',
      message: '确认清空所有记药数据？此操作不可撤销。',
      confirmText: '确认清空',
      confirmVariant: 'danger',
    })
  })

  it('confirm 返回 true → socket.emit 被调用 + 按钮进入 loading', async () => {
    mockConfirm.mockResolvedValue(true)
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')

    await btn.trigger('click')
    await vi.dynamicImportSettled()

    expect(mockSocket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ROUND_RESET, { roomId: 'test-room-123' })
    expect(mockIsResetting.value).toBe(true)
  })

  it('confirm 返回 false → socket.emit 未被调用', async () => {
    mockConfirm.mockResolvedValue(false)
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')

    await btn.trigger('click')
    await vi.dynamicImportSettled()

    expect(mockSocket.emit).not.toHaveBeenCalled()
    expect(mockIsResetting.value).toBe(false)
  })

  it('isResetting 为 true 时按钮显示"重置中..."且 disabled', async () => {
    mockIsResetting.value = true
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')

    expect(btn.text()).toBe('重置中...')
    expect((btn.element as HTMLButtonElement).disabled).toBe(true)
  })

  it('非房主模式：按钮 disabled', () => {
    mockIsCurrentUserHost.value = false
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')

    expect((btn.element as HTMLButtonElement).disabled).toBe(true)
  })

  it('包含正确的 data-testid', () => {
    const wrapper = mountComponent()
    expect(wrapper.find('[data-testid="control-bar"]').exists()).toBe(true)
  })

  it('5秒超时兜底恢复 isResetting', async () => {
    mockConfirm.mockResolvedValue(true)
    const wrapper = mountComponent()
    const btn = wrapper.find('[data-testid="new-round-btn"]')

    await btn.trigger('click')
    await vi.dynamicImportSettled()

    expect(mockIsResetting.value).toBe(true)

    vi.advanceTimersByTime(5000)
    expect(mockIsResetting.value).toBe(false)
  })
})
