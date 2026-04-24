import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import GridHeader from './GridHeader.vue'
import type { DrugConfig } from '@drug-tracker/shared'

const FULL_DICTIONARY: DrugConfig[] = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
  { key: 'wulong', name: '五龙', category: '恢复', sortOrder: 3 },
  { key: 'shexie', name: '蛇蝎', category: '控制', sortOrder: 4 },
  { key: 'wuhun', name: '无魂', category: '控制', sortOrder: 5 },
  { key: 'lingbao', name: '灵宝', category: '法宝', sortOrder: 6 },
]

// Mock configStore — 现在 GridHeader 直接读取 activeDrugColumns
let mockActiveDrugColumns: DrugConfig[] = []

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    get activeDrugColumns() { return mockActiveDrugColumns },
  })
}))

function intersect(templateKeys: string[], dict: DrugConfig[]): DrugConfig[] {
  return templateKeys
    .map(key => dict.find(d => d.key === key))
    .filter((d): d is DrugConfig => d !== undefined)
}

describe('GridHeader.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    mockActiveDrugColumns = [...FULL_DICTIONARY]
  })

  it('renders only drugs present in dictionary (intersection filter)', () => {
    mockActiveDrugColumns = intersect(['dajin', 'removed_drug', 'jiuzhuan'], FULL_DICTIONARY)
    const wrapper = mount(GridHeader)
    const columns = wrapper.findAll('[data-testid="drug-column"]')
    expect(columns).toHaveLength(2)
    expect(columns[0].text()).toBe('大金')
    expect(columns[1].text()).toBe('九转')
  })

  it('preserves template order, not dictionary order', () => {
    mockActiveDrugColumns = intersect(['lingbao', 'dajin', 'shexie'], FULL_DICTIONARY)
    const wrapper = mount(GridHeader)
    const columns = wrapper.findAll('[data-testid="drug-column"]')
    expect(columns).toHaveLength(3)
    expect(columns[0].text()).toBe('灵宝')
    expect(columns[1].text()).toBe('大金')
    expect(columns[2].text()).toBe('蛇蝎')
  })

  it('renders nothing when activeDrugColumns is empty', () => {
    mockActiveDrugColumns = []
    const wrapper = mount(GridHeader)
    const columns = wrapper.findAll('[data-testid="drug-column"]')
    expect(columns).toHaveLength(0)
  })

  it('renders all 6 default drugs correctly', () => {
    const wrapper = mount(GridHeader)
    const columns = wrapper.findAll('[data-testid="drug-column"]')
    expect(columns).toHaveLength(6)
    expect(columns[0].text()).toBe('大金')
    expect(columns[5].text()).toBe('灵宝')
  })
})
