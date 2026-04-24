import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import { computed, ref } from 'vue'
import DrugGrid from './DrugGrid.vue'
import type { DrugConfig } from '@drug-tracker/shared'

const FULL_DICTIONARY: DrugConfig[] = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
  { key: 'wulong', name: '五龙', category: '恢复', sortOrder: 3 },
]

const DEFAULT_TARGETS = ['一速', '二速', '物理', '法系', '化生']

let mockActiveDrugColumns: DrugConfig[] = []
let mockCurrentTemplate = { drugs: [] as string[], targets: DEFAULT_TARGETS }

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    get activeDrugColumns() { return mockActiveDrugColumns },
    get currentTemplate() { return mockCurrentTemplate },
    get drugDictionary() { return FULL_DICTIONARY },
    getDrugMaxQuantity: () => 10,
    updateTemplate: vi.fn(),
  })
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
    colTotal: (drugKey: string) => {
      return computed(() => {
        let sum = 0
        const suffix = `:${drugKey}`
        for (const [key, val] of Object.entries(mockGridData.value)) {
          if (key.endsWith(suffix)) sum += val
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

vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    socket: { value: { emit: vi.fn(), connected: true } },
    connectionStatus: ref('connected'),
    isConnected: ref(true),
  }),
}))

describe('DrugGrid.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockActiveDrugColumns = [...FULL_DICTIONARY]
    mockCurrentTemplate = {
      drugs: ['dajin', 'jiuzhuan', 'wulong'],
      targets: [...DEFAULT_TARGETS],
    }
    mockGridData.value = {}
    mockRoomStore.targetNames = []
    mockRoomStore.isCurrentUserHost = false
  })

  it('renders 5 GridTargetRow components (one per target)', () => {
    const wrapper = mount(DrugGrid)
    // GridTargetRow is a fragment component — count by target-name cells
    const names = wrapper.findAll('[data-testid="target-name"]')
    expect(names).toHaveLength(5)
  })

  it('renders target names from configStore when roomStore.targetNames is empty', () => {
    const wrapper = mount(DrugGrid)
    const names = wrapper.findAll('[data-testid="target-name"]')
    expect(names).toHaveLength(5)
    expect(names[0].text()).toBe('一速')
    expect(names[1].text()).toBe('二速')
    expect(names[2].text()).toBe('物理')
    expect(names[3].text()).toBe('法系')
    expect(names[4].text()).toBe('化生')
  })

  // === Story 5.6: roomStore.targetNames 优先 ===
  it('renders target names from roomStore when targetNames is non-empty', () => {
    mockRoomStore.targetNames = ['封系', '狮驼', '地府', '魔王', '龙宫']
    const wrapper = mount(DrugGrid)
    const names = wrapper.findAll('[data-testid="target-name"]')
    expect(names).toHaveLength(5)
    expect(names[0].text()).toBe('封系')
    expect(names[1].text()).toBe('狮驼')
    expect(names[2].text()).toBe('地府')
    expect(names[3].text()).toBe('魔王')
    expect(names[4].text()).toBe('龙宫')
  })

  it('falls back to configStore targets when roomStore.targetNames becomes empty', () => {
    mockRoomStore.targetNames = []
    const wrapper = mount(DrugGrid)
    const names = wrapper.findAll('[data-testid="target-name"]')
    expect(names[0].text()).toBe('一速')
  })

  it('renders GridCell values matching gridData', () => {
    mockGridData.value = { '0:dajin': 3, '0:jiuzhuan': 1, '1:wulong': 5 }
    const wrapper = mount(DrugGrid)
    const cells = wrapper.findAll('[data-testid="grid-cell"]')
    // 5 targets × 3 drugs = 15 cells
    expect(cells).toHaveLength(15)

    // First row: target 0 → dajin=3, jiuzhuan=1, wulong=0
    expect(cells[0].text()).toContain('3')
    expect(cells[1].text()).toContain('1')
    expect(cells[2].text()).toContain('0')

    // Second row: target 1 → dajin=0, jiuzhuan=0, wulong=5
    expect(cells[3].text()).toContain('0')
    expect(cells[4].text()).toContain('0')
    expect(cells[5].text()).toContain('5')
  })

  it('renders stats-row with col totals', () => {
    mockGridData.value = { '0:dajin': 2, '1:dajin': 3 }
    const wrapper = mount(DrugGrid)
    const colTotals = wrapper.findAll('[data-testid="col-total"]')
    expect(colTotals).toHaveLength(3) // 3 drugs
    expect(colTotals[0].text()).toBe('5') // dajin: 2 + 3
    expect(colTotals[1].text()).toBe('0') // jiuzhuan
    expect(colTotals[2].text()).toBe('0') // wulong
  })

  it('renders grand total', () => {
    mockGridData.value = { '0:dajin': 2, '1:jiuzhuan': 3, '2:wulong': 1 }
    const wrapper = mount(DrugGrid)
    const grandTotal = wrapper.find('[data-testid="grand-total"]')
    expect(grandTotal.exists()).toBe(true)
    expect(grandTotal.text()).toBe('6')
  })

  it('renders 0 cells when gridData is empty', () => {
    const wrapper = mount(DrugGrid)
    const cells = wrapper.findAll('[data-testid="grid-cell"]')
    expect(cells).toHaveLength(15) // 5 × 3
    cells.forEach(cell => expect(cell.text()).toContain('0'))
  })

  // ===== ARIA 属性 (Story 5.8) =====

  it('has role="grid" and aria-label on root', () => {
    const wrapper = mount(DrugGrid)
    const grid = wrapper.find('[data-testid="drug-grid"]')
    expect(grid.attributes('role')).toBe('grid')
    expect(grid.attributes('aria-label')).toBe('药品消耗记录网格')
  })

  it('drug column headers have role="columnheader"', () => {
    const wrapper = mount(DrugGrid)
    const headers = wrapper.findAll('[role="columnheader"]')
    // "目标" header + 3 drug columns + "合计" header = 5
    expect(headers.length).toBeGreaterThanOrEqual(3)
  })

  it('target rows have role="row"', () => {
    const wrapper = mount(DrugGrid)
    const rows = wrapper.findAll('[data-testid="grid-target-row"]')
    rows.forEach(row => {
      expect(row.attributes('role')).toBe('row')
    })
  })
})
