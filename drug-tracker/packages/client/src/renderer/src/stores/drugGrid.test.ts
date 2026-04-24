import { describe, it, expect, beforeEach, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useDrugGridStore } from './drugGrid'

// Mock window.electron.tokenStorage (auth store 需要)
Object.defineProperty(globalThis, 'window', {
  value: {
    electron: {
      tokenStorage: { save: vi.fn(), load: vi.fn(), clear: vi.fn() },
    },
  },
  writable: true,
})

// Mock useAuthStore 返回固定 username
vi.mock('@/stores/auth', () => ({
  useAuthStore: () => ({
    user: { username: 'player1' },
  }),
}))

describe('drugGrid store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  describe('gridData', () => {
    it('initializes as empty object', () => {
      const store = useDrugGridStore()
      expect(store.gridData).toEqual({})
    })
  })

  describe('cellAnimations', () => {
    it('initializes as empty object', () => {
      const store = useDrugGridStore()
      expect(store.cellAnimations).toEqual({})
    })
  })

  describe('initGrid', () => {
    it('resets gridData to empty object', () => {
      const store = useDrugGridStore()
      store.gridData = { '0:dajin': 3, '1:jiuzhuan': 2 }
      store.initGrid()
      expect(store.gridData).toEqual({})
    })

    it('resets cellAnimations to empty object', () => {
      const store = useDrugGridStore()
      store.cellAnimations = { '0:dajin': { type: 'self-flash', ts: 1000 } }
      store.initGrid()
      expect(store.cellAnimations).toEqual({})
    })

    it('resets syncBuffer to empty array (Story 6-1: 阻断跨回合幽灵重放)', () => {
      const store = useDrugGridStore()
      store.syncBuffer = [{ targetIndex: 0, drugKey: 'dajin', newValue: 5, operatorUsername: 'x' }]
      store.initGrid()
      expect(store.syncBuffer).toEqual([])
    })

    it('resets isSyncing to false (Story 6-1: 阻断跨回合幽灵重放)', () => {
      const store = useDrugGridStore()
      store.isSyncing = true
      store.initGrid()
      expect(store.isSyncing).toBe(false)
    })
  })

  describe('rowTotal', () => {
    it('returns 0 for empty gridData', () => {
      const store = useDrugGridStore()
      const total = store.rowTotal(0)
      expect(total.value).toBe(0)
    })

    it('sums all drugs for a specific target', () => {
      const store = useDrugGridStore()
      store.gridData = {
        '0:dajin': 3,
        '0:jiuzhuan': 1,
        '0:wulong': 2,
        '1:dajin': 5,
      }
      const total0 = store.rowTotal(0)
      expect(total0.value).toBe(6) // 3 + 1 + 2

      const total1 = store.rowTotal(1)
      expect(total1.value).toBe(5)
    })

    it('returns 0 for a target with no data', () => {
      const store = useDrugGridStore()
      store.gridData = { '0:dajin': 3 }
      const total = store.rowTotal(4)
      expect(total.value).toBe(0)
    })

    it('reacts to gridData changes', () => {
      const store = useDrugGridStore()
      const total = store.rowTotal(0)
      expect(total.value).toBe(0)

      store.gridData = { '0:dajin': 5 }
      expect(total.value).toBe(5)

      store.gridData = { ...store.gridData, '0:jiuzhuan': 3 }
      expect(total.value).toBe(8)
    })
  })

  describe('colTotal', () => {
    it('returns 0 for empty gridData', () => {
      const store = useDrugGridStore()
      const total = store.colTotal('dajin')
      expect(total.value).toBe(0)
    })

    it('sums all targets for a specific drug', () => {
      const store = useDrugGridStore()
      store.gridData = {
        '0:dajin': 3,
        '1:dajin': 2,
        '2:dajin': 1,
        '0:jiuzhuan': 10,
      }
      const total = store.colTotal('dajin')
      expect(total.value).toBe(6) // 3 + 2 + 1
    })

    it('returns 0 for a drug with no data', () => {
      const store = useDrugGridStore()
      store.gridData = { '0:dajin': 3 }
      const total = store.colTotal('wulong')
      expect(total.value).toBe(0)
    })

    it('reacts to gridData changes', () => {
      const store = useDrugGridStore()
      const total = store.colTotal('shexie')
      expect(total.value).toBe(0)

      store.gridData = { '0:shexie': 2 }
      expect(total.value).toBe(2)

      store.gridData = { ...store.gridData, '3:shexie': 4 }
      expect(total.value).toBe(6)
    })
  })

  // ========== Story 5-3 新增：动效元数据测试 ==========

  describe('applyServerUpdate', () => {
    it('correctly overwrites gridData for the given key', () => {
      const store = useDrugGridStore()
      store.gridData = { '0:dajin': 3 }
      store.applyServerUpdate(0, 'dajin', 5, 'teammate')
      expect(store.gridData['0:dajin']).toBe(5)
    })

    it('creates gridData entry if key does not exist', () => {
      const store = useDrugGridStore()
      store.applyServerUpdate(2, 'wulong', 7, 'teammate')
      expect(store.gridData['2:wulong']).toBe(7)
    })

    it('writes sync-pulse to cellAnimations for teammate operation', () => {
      const store = useDrugGridStore()
      store.applyServerUpdate(0, 'dajin', 5, 'teammate')
      expect(store.cellAnimations['0:dajin']).toEqual(
        expect.objectContaining({ type: 'sync-pulse' })
      )
    })

    it('does NOT overwrite cellAnimations for self operation (self-flash preserved)', () => {
      const store = useDrugGridStore()
      // 先触发 self-flash
      store.triggerSelfFlash(0, 'dajin')
      const selfFlashTs = store.cellAnimations['0:dajin'].ts

      // 然后收到自己操作的服务端广播
      store.applyServerUpdate(0, 'dajin', 1, 'player1')

      // self-flash 应保持不变
      expect(store.cellAnimations['0:dajin'].type).toBe('self-flash')
      expect(store.cellAnimations['0:dajin'].ts).toBe(selfFlashTs)
    })

    it('does NOT write any animation for self operation without existing flash', () => {
      const store = useDrugGridStore()
      store.applyServerUpdate(0, 'dajin', 1, 'player1')
      // 自己的操作不应写入 sync-pulse
      expect(store.cellAnimations['0:dajin']).toBeUndefined()
    })
  })

  describe('triggerSelfFlash', () => {
    it('writes self-flash to cellAnimations with timestamp', () => {
      const store = useDrugGridStore()
      store.triggerSelfFlash(1, 'jiuzhuan')
      expect(store.cellAnimations['1:jiuzhuan']).toEqual(
        expect.objectContaining({ type: 'self-flash', ts: expect.any(Number) })
      )
    })

    it('overwrites existing animation state', () => {
      const store = useDrugGridStore()
      store.cellAnimations = { '1:jiuzhuan': { type: 'sync-pulse', ts: 1000 } }
      store.triggerSelfFlash(1, 'jiuzhuan')
      expect(store.cellAnimations['1:jiuzhuan'].type).toBe('self-flash')
    })
  })

  describe('clearAnimation', () => {
    it('removes cellAnimations entry for the given key', () => {
      const store = useDrugGridStore()
      store.cellAnimations = { '0:dajin': { type: 'self-flash', ts: 1000 } }
      store.clearAnimation(0, 'dajin')
      expect(store.cellAnimations['0:dajin']).toBeUndefined()
    })

    it('does nothing if key does not exist', () => {
      const store = useDrugGridStore()
      store.clearAnimation(5, 'nonexistent')
      expect(store.cellAnimations).toEqual({})
    })
  })

  // ========== Story 5-5 新增：快照恢复与同步锁测试 ==========

  describe('startSync', () => {
    it('sets isSyncing to true and clears syncBuffer', () => {
      const store = useDrugGridStore()
      store.syncBuffer = [{ targetIndex: 0, drugKey: 'dajin', newValue: 5, operatorUsername: 'x' }]
      store.startSync()
      expect(store.isSyncing).toBe(true)
      expect(store.syncBuffer).toEqual([])
    })
  })

  describe('applySnapshot', () => {
    it('replaces gridData with parsed snapshot (string → number)', () => {
      const store = useDrugGridStore()
      store.gridData = { '0:old': 99 }
      store.applySnapshot({ '0:dajin': '3', '1:jiuzhuan': '5' })
      expect(store.gridData).toEqual({ '0:dajin': 3, '1:jiuzhuan': 5 })
    })

    it('releases isSyncing lock and clears syncBuffer after apply', () => {
      const store = useDrugGridStore()
      store.startSync()
      expect(store.isSyncing).toBe(true)
      store.applySnapshot({ '0:dajin': '1' })
      expect(store.isSyncing).toBe(false)
      expect(store.syncBuffer).toEqual([])
    })

    it('replays syncBuffer after applying snapshot (newValue overwrites)', () => {
      const store = useDrugGridStore()
      store.startSync()
      // 模拟 buffer 中有更新
      store.syncBuffer = [{ targetIndex: 0, drugKey: 'dajin', newValue: 6, operatorUsername: 'p2' }]
      store.applySnapshot({ '0:dajin': '5' })
      // buffer 的 newValue=6 应覆写快照的 5
      expect(store.gridData['0:dajin']).toBe(6)
    })

    it('handles empty snapshot correctly', () => {
      const store = useDrugGridStore()
      store.gridData = { '0:dajin': 3 }
      store.applySnapshot({})
      expect(store.gridData).toEqual({})
    })

    it('handles non-numeric values with fallback to 0', () => {
      const store = useDrugGridStore()
      store.applySnapshot({ '0:dajin': 'abc' })
      expect(store.gridData['0:dajin']).toBe(0)
    })
  })

  describe('applyServerUpdate with isSyncing', () => {
    it('buffers to syncBuffer when isSyncing is true', () => {
      const store = useDrugGridStore()
      store.startSync()
      store.applyServerUpdate(0, 'dajin', 5, 'teammate')
      // gridData should NOT be updated
      expect(store.gridData['0:dajin']).toBeUndefined()
      // syncBuffer should contain the update
      expect(store.syncBuffer).toHaveLength(1)
      expect(store.syncBuffer[0]).toEqual({
        targetIndex: 0, drugKey: 'dajin', newValue: 5, operatorUsername: 'teammate',
      })
    })

    it('updates gridData normally when isSyncing is false', () => {
      const store = useDrugGridStore()
      store.applyServerUpdate(0, 'dajin', 5, 'teammate')
      expect(store.gridData['0:dajin']).toBe(5)
    })
  })

  describe('竞态重放测试', () => {
    it('startSync → applyServerUpdate(buffer) → applySnapshot → buffer newValue overwrites snapshot', () => {
      const store = useDrugGridStore()
      store.startSync()

      // 模拟 buffer：队友在 HGETALL 窗口期内操作了 +1，newValue=6
      store.applyServerUpdate(0, 'dajin', 6, 'teammate')
      expect(store.syncBuffer).toHaveLength(1)

      // 快照返回旧值 5（HGETALL 在 HINCRBY 之前执行）
      store.applySnapshot({ '0:dajin': '5' })

      // 最终值应为 6（buffer 的 newValue 覆写了快照旧值）
      expect(store.gridData['0:dajin']).toBe(6)
      expect(store.isSyncing).toBe(false)
      expect(store.syncBuffer).toEqual([])
    })

    it('幂等重放：buffer newValue == snapshot value → 无副作用', () => {
      const store = useDrugGridStore()
      store.startSync()

      store.applyServerUpdate(0, 'dajin', 5, 'teammate')
      store.applySnapshot({ '0:dajin': '5' })

      // 重放相同值，无副作用
      expect(store.gridData['0:dajin']).toBe(5)
    })
  })
})
