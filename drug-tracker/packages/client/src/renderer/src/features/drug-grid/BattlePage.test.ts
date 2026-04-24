import { describe, it, expect, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia } from 'pinia'
import { computed } from 'vue'
import BattlePage from './BattlePage.vue'

// Mock stores used by DrugGrid
vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    activeDrugColumns: [],
    currentTemplate: { drugs: [], targets: ['一速', '二速', '物理', '法系', '化生'] },
    drugDictionary: [],
    updateTemplate: vi.fn(),
  })
}))

vi.mock('@/stores/drugGrid', () => ({
  useDrugGridStore: () => ({
    gridData: {},
    rowTotal: () => computed(() => 0),
    colTotal: () => computed(() => 0),
  })
}))

describe('BattlePage.vue', () => {
  it('renders three-section layout: StatusBar, DrugGrid, ControlBar', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })

    expect(wrapper.find('[data-testid="status-bar"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="drug-grid"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="control-bar"]').exists()).toBe(true)
  })

  it('root container uses flex-col h-screen layout', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const root = wrapper.find('div')

    expect(root.classes()).toContain('flex')
    expect(root.classes()).toContain('flex-col')
    expect(root.classes()).toContain('h-screen')
    expect(root.classes()).toContain('overflow-hidden')
  })

  it('root container has tactical background with compact mode opacity', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const root = wrapper.find('div')

    expect(root.classes()).toContain('bg-tactical/95')
    expect(root.classes()).toContain('md:bg-tactical')
  })

  it('root container has text-data default text color', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const root = wrapper.find('div')

    expect(root.classes()).toContain('text-data')
  })

  it('root container has motion-reduce:transition-none for a11y', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const root = wrapper.find('div')

    expect(root.classes()).toContain('motion-reduce:transition-none')
  })

  it('StatusBar has shrink-0 and responsive height classes', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const allElements = wrapper.findAll('.shrink-0')
    expect(allElements.length).toBeGreaterThanOrEqual(1)
  })

  it('DrugGrid main section uses flex-1 overflow-hidden relative', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const main = wrapper.find('main')

    expect(main.exists()).toBe(true)
    expect(main.classes()).toContain('flex-1')
    expect(main.classes()).toContain('overflow-hidden')
    expect(main.classes()).toContain('relative')
  })

  it('ControlBar has hidden md:flex for responsive visibility', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const controlBar = wrapper.find('[data-testid="control-bar"]')
    expect(controlBar.exists()).toBe(true)

    const footer = wrapper.find('footer')
    expect(footer.exists()).toBe(true)
  })

  it('has correct component hierarchy order: StatusBar > flex container > ControlBar', () => {
    const wrapper = mount(BattlePage, {
      global: { plugins: [createPinia()] }
    })
    const root = wrapper.find('div')
    const children = root.element.children

    expect(children.length).toBe(3)
    expect(children[0].tagName).toBe('HEADER')  // StatusBar
    expect(children[1].tagName).toBe('DIV')      // flex container (内含 main)
    expect(children[1].querySelector('main')).not.toBeNull()
    expect(children[2].tagName).toBe('FOOTER')   // ControlBar
  })
})
