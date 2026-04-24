import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { computed, ref } from 'vue'
import GridTargetRow from './GridTargetRow.vue'
import type { DrugConfig } from '@drug-tracker/shared'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

const DRUGS: DrugConfig[] = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
]

let mockActiveDrugColumns: DrugConfig[] = []

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    get activeDrugColumns() { return mockActiveDrugColumns },
    getDrugMaxQuantity: () => 10,
  }),
  TARGET_PRESETS: [
    { group: '位置', options: ['一速', '二速', '三速'] },
    { group: '定位', options: ['物理', '法系'] },
  ],
}))

const mockGridData = ref<Record<string, number>>({})

vi.mock('@/stores/drugGrid', () => ({
  useDrugGridStore: () => ({
    get gridData() { return mockGridData.value },
    cellAnimations: {},
    isSyncing: false,
    syncBuffer: [],
    triggerSelfFlash: vi.fn(),
    clearAnimation: vi.fn(),
    rowTotal: (targetIndex: number) => {
      return computed(() => {
        let sum = 0
        const prefix = `${targetIndex}:`
        for (const [key, val] of Object.entries(mockGridData.value)) {
          if (key.startsWith(prefix)) sum += val
        }
        return sum
      })
    },
  })
}))

const mockRoomStore = {
  roomId: 'test-room',
  targetNames: [] as string[],
  isCurrentUserHost: false,
}

vi.mock('@/stores/room', () => ({
  useRoomStore: () => mockRoomStore,
}))

const mockSocketEmit = vi.fn()
const mockSocketValue = ref<{ connected: boolean; emit: typeof mockSocketEmit } | null>({
  connected: true,
  emit: mockSocketEmit,
})

vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    socket: mockSocketValue,
    connectionStatus: ref('connected'),
    isConnected: ref(true),
  }),
}))

describe('GridTargetRow.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockActiveDrugColumns = [...DRUGS]
    mockGridData.value = {}
    mockSocketEmit.mockClear()
    mockRoomStore.roomId = 'test-room'
    mockRoomStore.isCurrentUserHost = false
    mockSocketValue.value = { connected: true, emit: mockSocketEmit }
  })

  // === 基础渲染测试 ===

  it('renders target name', () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: false, drugCount: 2 },
    })
    const name = wrapper.find('[data-testid="target-name"]')
    expect(name.text()).toContain('一速')
  })

  it('renders N GridCell components matching drug count', () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: false, drugCount: 2 },
    })
    const cells = wrapper.findAll('[data-testid="grid-cell"]')
    expect(cells).toHaveLength(2)
  })

  it('renders row total', () => {
    mockGridData.value = { '2:dajin': 3, '2:jiuzhuan': 2 }
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 2, targetName: '物理', isHost: false, drugCount: 2 },
    })
    const total = wrapper.find('[data-testid="row-total"]')
    expect(total.text()).toBe('5')
  })

  it('renders 0 row total when no data', () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: false, drugCount: 2 },
    })
    const total = wrapper.find('[data-testid="row-total"]')
    expect(total.text()).toBe('0')
  })

  // === AC1: 房主下拉菜单测试 ===

  it('should show dropdown on click when isHost=true', async () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: true, drugCount: 2 },
    })

    await wrapper.find('[data-testid="target-name"]').trigger('click')

    // 出现下拉面板（包含预设选项）
    expect(wrapper.text()).toContain('位置')
    expect(wrapper.text()).toContain('二速')
  })

  it('should NOT show dropdown on click when isHost=false', async () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: false, drugCount: 2 },
    })

    await wrapper.find('[data-testid="target-name"]').trigger('click')

    // 无下拉面板
    expect(wrapper.text()).not.toContain('定位')
  })

  it('should not have cursor-pointer class when isHost=false', () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: false, drugCount: 2 },
    })
    const nameEl = wrapper.find('[data-testid="target-name"]')
    expect(nameEl.classes()).not.toContain('cursor-pointer')
  })

  // === 预设选择测试 ===

  it('should emit socket TARGET_UPDATE when selecting a preset', async () => {
    mockRoomStore.roomId = 'test-room'

    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 1, targetName: '二速', isHost: true, drugCount: 2 },
    })

    await wrapper.find('[data-testid="target-name"]').trigger('click')

    // 找到"物理"选项并点击
    const options = wrapper.findAll('.cursor-pointer')
    const physicalOption = options.find(o => o.text() === '物理')
    expect(physicalOption).toBeDefined()
    await physicalOption!.trigger('click')

    expect(mockSocketEmit).toHaveBeenCalledWith(SOCKET_EVENTS.TARGET_UPDATE, {
      roomId: 'test-room',
      targetIndex: 1,
      newName: '物理',
    })
  })

  it('should NOT emit socket when selecting the same name', async () => {
    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: true, drugCount: 2 },
    })

    await wrapper.find('[data-testid="target-name"]').trigger('click')

    // 找到"一速"选项并点击（与当前名称相同）
    const options = wrapper.findAll('.cursor-pointer')
    const sameOption = options.find(o => o.text() === '一速')
    expect(sameOption).toBeDefined()
    await sameOption!.trigger('click')

    expect(mockSocketEmit).not.toHaveBeenCalled()
  })

  // === 自定义输入测试 ===

  it('should show custom input and emit on confirm', async () => {
    mockRoomStore.roomId = 'test-room'

    const wrapper = mount(GridTargetRow, {
      props: { targetIndex: 0, targetName: '一速', isHost: true, drugCount: 2 },
    })

    // 打开下拉
    await wrapper.find('[data-testid="target-name"]').trigger('click')

    // 点击"自定义输入..."
    const customTrigger = wrapper.find('[data-testid="custom-input-trigger"]')
    expect(customTrigger.exists()).toBe(true)
    await customTrigger.trigger('click')

    // 应出现 input
    const input = wrapper.find('[data-testid="custom-name-input"]')
    expect(input.exists()).toBe(true)

    // 输入新名称并按 Enter
    await input.setValue('狮驼-飞机')
    await input.trigger('keyup.enter')

    expect(mockSocketEmit).toHaveBeenCalledWith(SOCKET_EVENTS.TARGET_UPDATE, {
      roomId: 'test-room',
      targetIndex: 0,
      newName: '狮驼-飞机',
    })
  })
})
