import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount, type VueWrapper } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { ref } from 'vue'
import GridCell from './GridCell.vue'
import { GRID_NAV_KEY, useGridKeyboardNav } from './useGridKeyboardNav'
import type { CellAnimation } from '@/stores/drugGrid'

// Mock data
const mockGridData = ref<Record<string, number>>({})
const mockCellAnimations = ref<Record<string, CellAnimation>>({})
const mockIsSyncing = ref(false)
const mockSyncBuffer = ref<unknown[]>([])
const mockTriggerSelfFlash = vi.fn()
const mockClearAnimation = vi.fn()
const mockApplyServerUpdate = vi.fn()

vi.mock('@/stores/drugGrid', () => ({
  useDrugGridStore: () => ({
    get gridData() { return mockGridData.value },
    get cellAnimations() { return mockCellAnimations.value },
    get isSyncing() { return mockIsSyncing.value },
    set isSyncing(v: boolean) { mockIsSyncing.value = v },
    get syncBuffer() { return mockSyncBuffer.value },
    set syncBuffer(v: unknown[]) { mockSyncBuffer.value = v },
    triggerSelfFlash: (...args: unknown[]) => mockTriggerSelfFlash(...args),
    clearAnimation: (...args: unknown[]) => mockClearAnimation(...args),
    applyServerUpdate: (...args: unknown[]) => mockApplyServerUpdate(...args),
  }),
}))

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    getDrugMaxQuantity: (key: string) => {
      void key
      return 10
    },
  }),
}))

const mockRoomId = ref<string | null>('room-123')
vi.mock('@/stores/room', () => ({
  useRoomStore: () => ({
    get roomId() { return mockRoomId.value },
  }),
}))

const mockSocketEmit = vi.fn()
const mockSocketValue = ref<{ emit: typeof mockSocketEmit } | null>({
  emit: mockSocketEmit,
})
const mockConnectionStatus = ref<'connected' | 'disconnected' | 'reconnecting'>('connected')

vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    socket: mockSocketValue,
    connectionStatus: mockConnectionStatus,
    isConnected: ref(true),
  }),
}))

describe('GridCell.vue', () => {
  let wrapper: VueWrapper

  beforeEach(() => {
    setActivePinia(createPinia())
    vi.useFakeTimers()
    mockGridData.value = {}
    mockCellAnimations.value = {}
    mockIsSyncing.value = false
    mockSyncBuffer.value = []
    mockConnectionStatus.value = 'connected'
    mockTriggerSelfFlash.mockClear()
    mockClearAnimation.mockClear()
    mockSocketEmit.mockClear()
    mockRoomId.value = 'room-123'
    mockSocketValue.value = { emit: mockSocketEmit }
  })

  afterEach(() => {
    wrapper?.unmount()
    vi.useRealTimers()
  })

  function mountCell(props?: {
    targetIndex?: number
    drugKey?: string
    targetName?: string
    drugName?: string
    colIndex?: number
    disabled?: boolean
  }, withGridNav?: boolean) {
    const gridNav = withGridNav ? useGridKeyboardNav(() => 5, () => 6) : undefined
    wrapper = mount(GridCell, {
      props: {
        targetIndex: props?.targetIndex ?? 0,
        drugKey: props?.drugKey ?? 'dajin',
        targetName: props?.targetName ?? '一速',
        drugName: props?.drugName ?? '大金',
        colIndex: props?.colIndex ?? 0,
        disabled: props?.disabled,
      },
      global: {
        provide: gridNav ? { [GRID_NAV_KEY as symbol]: gridNav } : {},
      },
    })
    return { wrapper, gridNav }
  }

  // ===== ARIA 属性 =====

  it('has role="button"', () => {
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').attributes('role')).toBe('button')
  })

  it('aria-label contains target name, drug name, value and instructions', () => {
    mockGridData.value = { '0:dajin': 3 }
    mountCell()
    const label = wrapper.find('[data-testid="grid-cell"]').attributes('aria-label')
    expect(label).toBe('目标一速 药品大金 当前值3。按 Enter 键加一，按 Shift 加 Enter 键减一。')
  })

  it('aria-label updates dynamically when value changes', async () => {
    mockGridData.value = { '0:dajin': 1 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').attributes('aria-label')).toContain('当前值1')

    mockGridData.value = { '0:dajin': 5 }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="grid-cell"]').attributes('aria-label')).toContain('当前值5')
  })

  // ===== Roving Tabindex =====

  it('focused cell has tabindex="0", non-focused has tabindex="-1"', () => {
    const { wrapper } = mountCell({ targetIndex: 0, colIndex: 0 }, true)
    // (0,0) is default focus → tabindex="0"
    expect(wrapper.find('[data-testid="grid-cell"]').attributes('tabindex')).toBe('0')
  })

  it('non-focused cell has tabindex="-1"', () => {
    const { wrapper } = mountCell({ targetIndex: 1, colIndex: 2 }, true)
    // Default focus is (0,0), this cell is (1,2) → tabindex="-1"
    expect(wrapper.find('[data-testid="grid-cell"]').attributes('tabindex')).toBe('-1')
  })

  // ===== 焦点环 =====

  it('has focus-visible ring classes', () => {
    mountCell()
    const classes = wrapper.find('[data-testid="grid-cell"]').classes()
    expect(classes).toContain('focus-visible:ring-2')
    expect(classes).toContain('focus-visible:outline-none')
  })

  // ===== 键盘交互 =====

  it('Enter key triggers +1 operation', async () => {
    mountCell()
    await wrapper.find('[data-testid="grid-cell"]').trigger('keydown', { key: 'Enter' })

    expect(mockTriggerSelfFlash).toHaveBeenCalledWith(0, 'dajin')
    expect(mockSocketEmit).toHaveBeenCalledWith('drug:increment', {
      roomId: 'room-123',
      targetIndex: 0,
      drugKey: 'dajin',
      delta: 1,
    })
  })

  it('Space key triggers +1 operation', async () => {
    mountCell()
    await wrapper.find('[data-testid="grid-cell"]').trigger('keydown', { key: ' ' })

    expect(mockTriggerSelfFlash).toHaveBeenCalledWith(0, 'dajin')
    expect(mockSocketEmit).toHaveBeenCalledWith('drug:increment', {
      roomId: 'room-123',
      targetIndex: 0,
      drugKey: 'dajin',
      delta: 1,
    })
  })

  it('Shift+Enter triggers -1 operation', async () => {
    mountCell()
    await wrapper.find('[data-testid="grid-cell"]').trigger('keydown', { key: 'Enter', shiftKey: true })

    expect(mockTriggerSelfFlash).toHaveBeenCalledWith(0, 'dajin')
    expect(mockSocketEmit).toHaveBeenCalledWith('drug:increment', {
      roomId: 'room-123',
      targetIndex: 0,
      drugKey: 'dajin',
      delta: -1,
    })
  })

  // ===== @focus syncs gridNav =====

  it('@focus triggers gridNav.syncFocus', async () => {
    const { wrapper, gridNav } = mountCell({ targetIndex: 2, colIndex: 3 }, true)
    await wrapper.find('[data-testid="grid-cell"]').trigger('focus')

    expect(gridNav!.focusRow.value).toBe(2)
    expect(gridNav!.focusCol.value).toBe(3)
  })

  // ===== 基础渲染 =====

  it('renders value from gridData', () => {
    mockGridData.value = { '0:dajin': 5 }
    mountCell()
    expect(wrapper.text()).toContain('5')
  })

  it('renders 0 when gridData has no entry', () => {
    mountCell()
    expect(wrapper.text()).toContain('0')
  })

  it('root node has select-none class (prevents text selection)', () => {
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('select-none')
  })

  // ===== 点击交互 =====

  it('click triggers socket emit with delta: +1 and triggerSelfFlash', async () => {
    mountCell()
    await wrapper.find('[data-testid="grid-cell"]').trigger('click')

    expect(mockTriggerSelfFlash).toHaveBeenCalledWith(0, 'dajin')
    expect(mockSocketEmit).toHaveBeenCalledWith('drug:increment', {
      roomId: 'room-123',
      targetIndex: 0,
      drugKey: 'dajin',
      delta: 1,
    })
  })

  it('shift+click triggers socket emit with delta: -1', async () => {
    mountCell()
    await wrapper.find('[data-testid="grid-cell"]').trigger('click', { shiftKey: true })

    expect(mockTriggerSelfFlash).toHaveBeenCalledWith(0, 'dajin')
    expect(mockSocketEmit).toHaveBeenCalledWith('drug:increment', {
      roomId: 'room-123',
      targetIndex: 0,
      drugKey: 'dajin',
      delta: -1,
    })
  })

  it('minus hotzone click triggers delta: -1 without bubbling', async () => {
    mountCell()
    const hotzone = wrapper.find('[data-testid="minus-hotzone"]')
    expect(hotzone.exists()).toBe(true)

    await hotzone.trigger('click')

    expect(mockSocketEmit).toHaveBeenCalledWith('drug:increment', {
      roomId: 'room-123',
      targetIndex: 0,
      drugKey: 'dajin',
      delta: -1,
    })

    expect(mockSocketEmit).toHaveBeenCalledTimes(1)
  })

  // ===== disabled 状态 =====

  it('disabled state: click has no response', async () => {
    mountCell({ disabled: true })
    await wrapper.find('[data-testid="grid-cell"]').trigger('click')

    expect(mockTriggerSelfFlash).not.toHaveBeenCalled()
    expect(mockSocketEmit).not.toHaveBeenCalled()
  })

  it('disabled state: minus hotzone is not rendered', () => {
    mountCell({ disabled: true })
    expect(wrapper.find('[data-testid="minus-hotzone"]').exists()).toBe(false)
  })

  it('disabled state: has pointer-events-none and opacity-50 classes', () => {
    mountCell({ disabled: true })
    const cell = wrapper.find('[data-testid="grid-cell"]')
    expect(cell.classes()).toContain('pointer-events-none')
    expect(cell.classes()).toContain('opacity-50')
  })

  it('disabled state: Enter key has no response', async () => {
    mountCell({ disabled: true })
    await wrapper.find('[data-testid="grid-cell"]').trigger('keydown', { key: 'Enter' })

    expect(mockTriggerSelfFlash).not.toHaveBeenCalled()
    expect(mockSocketEmit).not.toHaveBeenCalled()
  })

  // ===== 阈值变色 =====

  it('value 0 → text-data class', () => {
    mockGridData.value = { '0:dajin': 0 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('text-data')
  })

  it('value 3 (30%) → text-data class (below 50%)', () => {
    mockGridData.value = { '0:dajin': 3 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('text-data')
  })

  it('value 5 (50%) → text-warn class', () => {
    mockGridData.value = { '0:dajin': 5 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('text-warn')
  })

  it('value 7 (70%) → text-warn class', () => {
    mockGridData.value = { '0:dajin': 7 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('text-warn')
  })

  it('value 8 (80%) → text-danger class', () => {
    mockGridData.value = { '0:dajin': 8 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('text-danger')
  })

  it('value 10 (100%) → text-danger class', () => {
    mockGridData.value = { '0:dajin': 10 }
    mountCell()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('text-danger')
  })

  // ===== 动效 class =====

  it('applies animate-self-flash class when cellAnimations has self-flash', async () => {
    mountCell()
    mockCellAnimations.value = { '0:dajin': { type: 'self-flash', ts: Date.now() } }
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('animate-self-flash')
  })

  it('applies animate-sync-pulse class when cellAnimations has sync-pulse', async () => {
    mountCell()
    mockCellAnimations.value = { '0:dajin': { type: 'sync-pulse', ts: Date.now() } }
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('animate-sync-pulse')
  })

  it('clears animation class after timeout (self-flash 150ms)', async () => {
    mountCell()
    mockCellAnimations.value = { '0:dajin': { type: 'self-flash', ts: Date.now() } }
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('animate-self-flash')

    vi.advanceTimersByTime(150)
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="grid-cell"]').classes()).not.toContain('animate-self-flash')
    expect(mockClearAnimation).toHaveBeenCalledWith(0, 'dajin')
  })

  it('狂点防御：rapid triggers clear previous timer, second flash plays fully', async () => {
    mountCell()
    mockClearAnimation.mockClear()

    // 第一次 self-flash
    mockCellAnimations.value = { '0:dajin': { type: 'self-flash', ts: 1000 } }
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('animate-self-flash')

    // 50ms 后第二次 self-flash（狂点）
    vi.advanceTimersByTime(50)
    mockCellAnimations.value = { '0:dajin': { type: 'self-flash', ts: 1050 } }
    await wrapper.vm.$nextTick()

    // 再过 100ms（第一次 150ms 还没到，第二次 150ms 未到）
    vi.advanceTimersByTime(100)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).toContain('animate-self-flash')

    // 再过 50ms（第二次总共 150ms 到了）
    vi.advanceTimersByTime(50)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="grid-cell"]').classes()).not.toContain('animate-self-flash')

    expect(mockClearAnimation).toHaveBeenCalledTimes(1)
  })
})
