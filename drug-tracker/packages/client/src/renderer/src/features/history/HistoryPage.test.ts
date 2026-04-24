import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'

const mockPush = vi.fn()

vi.mock('vue-router', () => ({
  useRouter: () => ({ push: mockPush }),
}))

const mockHistoryDb = {
  getList: vi.fn().mockResolvedValue({
    rows: [
      { id: 1, roomId: '8866', timestamp: '2026-03-20T15:30:00.000Z', targetNames: '["一速","二速","物理","法系","化生"]' },
      { id: 2, roomId: '8866', timestamp: '2026-03-20T14:15:00.000Z', targetNames: '["一速","二速","物理"]' },
    ],
    total: 2,
  }),
  getDetail: vi.fn().mockResolvedValue({
    id: 1,
    roomId: '8866',
    timestamp: '2026-03-20T15:30:00.000Z',
    gridData: '{"0:dajin":"3","0:jiuzhuan":"1","1:dajin":"1"}',
    targetNames: '["一速","二速","物理","法系","化生"]',
    drugNames: '[{"key":"dajin","name":"大金"},{"key":"jiuzhuan","name":"九转"}]',
  }),
  saveRound: vi.fn().mockResolvedValue({ id: 1 }),
}

vi.stubGlobal('window', {
  ...globalThis.window,
  electron: { historyDb: mockHistoryDb },
})

// Mock HistoryGridReadOnly
vi.mock('./HistoryGridReadOnly.vue', () => ({
  default: {
    name: 'HistoryGridReadOnly',
    props: ['gridData', 'targets', 'drugs'],
    template: '<div data-testid="grid-readonly">Grid</div>',
  },
}))

import HistoryPage from './HistoryPage.vue'

describe('HistoryPage.vue', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('挂载后自动调用 loadList', async () => {
    mount(HistoryPage)
    await flushPromises()
    expect(mockHistoryDb.getList).toHaveBeenCalledWith(1, 20)
  })

  it('渲染历史列表条目', async () => {
    const wrapper = mount(HistoryPage)
    await flushPromises()

    expect(wrapper.text()).toContain('8866')
    expect(wrapper.text()).toContain('一速, 二速, 物理, 法系, 化生')
  })

  it('时间格式化使用本地时区', async () => {
    const wrapper = mount(HistoryPage)
    await flushPromises()

    // 验证时间已经被格式化（非原始 ISO 字符串）
    expect(wrapper.text()).not.toContain('2026-03-20T15:30:00.000Z')
  })

  it('点击条目展开网格详情', async () => {
    const wrapper = mount(HistoryPage)
    await flushPromises()

    // 使用 DOM click 代替 vue-test-utils trigger（happy-dom 兼容）
    const items = wrapper.findAll('.cursor-pointer')
    items[0].element.click()
    await flushPromises()

    expect(mockHistoryDb.getDetail).toHaveBeenCalledWith(1)
    expect(wrapper.find('[data-testid="grid-readonly"]').exists()).toBe(true)
  })

  it('再次点击收起详情', async () => {
    const wrapper = mount(HistoryPage)
    await flushPromises()

    const items = wrapper.findAll('.cursor-pointer')
    items[0].element.click()
    await flushPromises()
    expect(wrapper.find('[data-testid="grid-readonly"]').exists()).toBe(true)

    items[0].element.click()
    await flushPromises()
    expect(wrapper.find('[data-testid="grid-readonly"]').exists()).toBe(false)
  })

  it('"返回大厅"按钮 → router.push("/lobby")', async () => {
    const wrapper = mount(HistoryPage)
    await flushPromises()

    const backBtn = wrapper.find('button')
    expect(backBtn.text()).toContain('返回大厅')
    ;(backBtn.element as HTMLButtonElement).click()
    await flushPromises()
    expect(mockPush).toHaveBeenCalledWith('/lobby')
  })

  it('空状态显示"暂无历史记录"', async () => {
    mockHistoryDb.getList.mockResolvedValueOnce({ rows: [], total: 0 })
    const wrapper = mount(HistoryPage)
    await flushPromises()

    expect(wrapper.text()).toContain('暂无历史记录')
  })

  it('加载更多按钮在 hasMore 时可见', async () => {
    mockHistoryDb.getList.mockResolvedValueOnce({
      rows: [{ id: 1, roomId: '8866', timestamp: '2026-03-20T15:30:00.000Z', targetNames: '["一速"]' }],
      total: 25,
    })
    const wrapper = mount(HistoryPage)
    await flushPromises()

    expect(wrapper.text()).toContain('加载更多')
  })
})
