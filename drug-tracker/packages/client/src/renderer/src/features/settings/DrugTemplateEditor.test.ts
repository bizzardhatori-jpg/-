import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import { createPinia, setActivePinia } from 'pinia'
import DrugTemplateEditor from './DrugTemplateEditor.vue'
import type { DrugConfig } from '@drug-tracker/shared'

// Mock configStore
const mockUpdateTemplate = vi.fn()
let mockDrugDictionary: DrugConfig[] = []
let mockCurrentTemplate = { drugs: [] as string[], targets: [] as string[] }

vi.mock('@/stores/config', () => ({
  useConfigStore: () => ({
    get drugDictionary() { return mockDrugDictionary },
    get currentTemplate() { return mockCurrentTemplate },
    updateTemplate: mockUpdateTemplate,
  })
}))

const DICT: DrugConfig[] = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
  { key: 'wulong', name: '五龙', category: '恢复', sortOrder: 3 },
]

describe('DrugTemplateEditor.vue', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    mockDrugDictionary = [...DICT]
    mockCurrentTemplate = {
      drugs: ['dajin', 'jiuzhuan'],
      targets: ['一速', '二速', '物理', '法系', '化生'],
    }
  })

  function mountEditor() {
    return mount(DrugTemplateEditor)
  }

  it('renders 5 target input fields with current values', () => {
    const wrapper = mountEditor()
    const inputs = wrapper.findAll('input[type="text"]')
    expect(inputs).toHaveLength(5)
    expect((inputs[0].element as HTMLInputElement).value).toBe('一速')
    expect((inputs[4].element as HTMLInputElement).value).toBe('化生')
  })

  it('displays drug checkboxes from dictionary', () => {
    const wrapper = mountEditor()
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    expect(checkboxes).toHaveLength(3) // 3 drugs in dict
  })

  it('shows correct checked state for selected drugs', () => {
    const wrapper = mountEditor()
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    // dajin and jiuzhuan are selected, wulong is not
    expect((checkboxes[0].element as HTMLInputElement).checked).toBe(true)
    expect((checkboxes[1].element as HTMLInputElement).checked).toBe(true)
    expect((checkboxes[2].element as HTMLInputElement).checked).toBe(false)
  })

  it('cancel does not update store', async () => {
    const wrapper = mountEditor()

    // Modify a target
    const inputs = wrapper.findAll('input[type="text"]')
    await inputs[0].setValue('修改后')

    // Click cancel
    const cancelBtn = wrapper.findAll('button').find(b => b.text() === '取消')!
    await cancelBtn.trigger('click')

    expect(mockUpdateTemplate).not.toHaveBeenCalled()
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('save calls updateTemplate and emits close', async () => {
    const wrapper = mountEditor()

    const saveBtn = wrapper.findAll('button').find(b => b.text() === '保存')!
    await saveBtn.trigger('click')

    expect(mockUpdateTemplate).toHaveBeenCalledTimes(1)
    const callArg = mockUpdateTemplate.mock.calls[0][0]
    expect(callArg.drugs).toEqual(['dajin', 'jiuzhuan'])
    expect(callArg.targets).toEqual(['一速', '二速', '物理', '法系', '化生'])
    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('editing targets does not pollute store (deep copy isolation)', async () => {
    const originalTargets = [...mockCurrentTemplate.targets]
    const wrapper = mountEditor()

    const inputs = wrapper.findAll('input[type="text"]')
    await inputs[0].setValue('已修改')

    // Store should remain unchanged
    expect(mockCurrentTemplate.targets).toEqual(originalTargets)
  })

  it('toggling checkbox adds/removes drug from local list', async () => {
    const wrapper = mountEditor()

    // Uncheck dajin (first checkbox)
    const checkboxes = wrapper.findAll('input[type="checkbox"]')
    await checkboxes[0].trigger('change')

    // Save and verify dajin removed
    const saveBtn = wrapper.findAll('button').find(b => b.text() === '保存')!
    await saveBtn.trigger('click')

    const callArg = mockUpdateTemplate.mock.calls[0][0]
    expect(callArg.drugs).toEqual(['jiuzhuan'])
  })

  it('move up/down reorders selected drugs', async () => {
    const wrapper = mountEditor()

    // Find move-down button for first drug (dajin)
    const orderSection = wrapper.findAll('button').filter(b => b.text() === '↓')
    // Click down on first item
    await orderSection[0].trigger('click')

    // Save to check reordered drugs
    const saveBtn = wrapper.findAll('button').find(b => b.text() === '保存')!
    await saveBtn.trigger('click')

    const callArg = mockUpdateTemplate.mock.calls[0][0]
    expect(callArg.drugs).toEqual(['jiuzhuan', 'dajin'])
  })
})
