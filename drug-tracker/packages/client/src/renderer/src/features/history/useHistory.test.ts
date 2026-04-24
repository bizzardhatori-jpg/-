import { describe, it, expect, beforeEach, vi } from 'vitest'
import { useHistory } from './useHistory'

const mockHistoryDb = {
  saveRound: vi.fn().mockResolvedValue({ id: 1 }),
  getList: vi.fn().mockResolvedValue({
    rows: [
      { id: 1, roomId: '8866', timestamp: '2026-03-20T15:30:00.000Z', targetNames: '["一速","二速"]' },
      { id: 2, roomId: '8866', timestamp: '2026-03-20T14:15:00.000Z', targetNames: '["一速","二速"]' },
    ],
    total: 25,
  }),
  getDetail: vi.fn().mockResolvedValue({
    id: 1,
    roomId: '8866',
    timestamp: '2026-03-20T15:30:00.000Z',
    gridData: '{"0:dajin":"3","0:jiuzhuan":"1"}',
    targetNames: '["一速","二速"]',
    drugNames: '[{"key":"dajin","name":"大金"},{"key":"jiuzhuan","name":"九转"}]',
  }),
}

vi.stubGlobal('window', {
  ...globalThis.window,
  electron: { historyDb: mockHistoryDb },
})

describe('useHistory', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('loadList 调用 getList IPC 并更新 list/total', async () => {
    const { list, total, loadList } = useHistory()

    await loadList()

    expect(mockHistoryDb.getList).toHaveBeenCalledWith(1, 20)
    expect(list.value).toHaveLength(2)
    expect(total.value).toBe(25)
  })

  it('loadMore 在 hasMore 时加载下一页并追加数据', async () => {
    const { list, loadList, loadMore, hasMore } = useHistory()

    await loadList()
    expect(list.value).toHaveLength(2)
    expect(hasMore.value).toBe(true)

    mockHistoryDb.getList.mockResolvedValueOnce({
      rows: [{ id: 3, roomId: '8866', timestamp: '2026-03-20T13:00:00.000Z', targetNames: '["三速"]' }],
      total: 25,
    })

    await loadMore()
    expect(mockHistoryDb.getList).toHaveBeenCalledWith(2, 20)
    expect(list.value).toHaveLength(3)
  })

  it('toggleDetail 展开详情', async () => {
    const { expandedId, currentDetail, toggleDetail } = useHistory()

    await toggleDetail(1)

    expect(expandedId.value).toBe(1)
    expect(currentDetail.value).not.toBeNull()
    expect(currentDetail.value!.id).toBe(1)
    expect(mockHistoryDb.getDetail).toHaveBeenCalledWith(1)
  })

  it('toggleDetail 相同 id 时收起', async () => {
    const { expandedId, currentDetail, toggleDetail } = useHistory()

    await toggleDetail(1)
    expect(expandedId.value).toBe(1)

    await toggleDetail(1)
    expect(expandedId.value).toBeNull()
    expect(currentDetail.value).toBeNull()
  })
})
