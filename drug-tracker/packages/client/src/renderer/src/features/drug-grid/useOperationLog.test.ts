import { describe, it, expect, beforeEach } from 'vitest'
import { useOperationLog, type OperationLogEntry } from './useOperationLog'

function makeEntry(overrides?: Partial<OperationLogEntry>): OperationLogEntry {
  return {
    timestamp: new Date('2026-03-20T10:00:00'),
    username: '玩家A',
    targetName: '一速',
    drugName: '大金',
    delta: 1,
    ...overrides,
  }
}

describe('useOperationLog', () => {
  beforeEach(() => {
    // 清空单例日志
    const { clearLogs } = useOperationLog()
    clearLogs()
  })

  it('addLog 正确添加日志条目', () => {
    const { logs, addLog } = useOperationLog()
    const entry = makeEntry()
    addLog(entry)

    expect(logs.value).toHaveLength(1)
    expect(logs.value[0]).toEqual(entry)
  })

  it('超过 5 条自动裁剪，保留最新 5 条', () => {
    const { logs, addLog } = useOperationLog()

    for (let i = 0; i < 7; i++) {
      addLog(makeEntry({ username: `玩家${i}` }))
    }

    expect(logs.value).toHaveLength(5)
    expect(logs.value[0].username).toBe('玩家2')
    expect(logs.value[4].username).toBe('玩家6')
  })

  it('clearLogs 清空所有日志', () => {
    const { logs, addLog, clearLogs } = useOperationLog()
    addLog(makeEntry())
    addLog(makeEntry())

    expect(logs.value).toHaveLength(2)
    clearLogs()
    expect(logs.value).toHaveLength(0)
  })

  it('多次调用 useOperationLog() 返回同一份 logs（单例验证）', () => {
    const instance1 = useOperationLog()
    const instance2 = useOperationLog()

    instance1.addLog(makeEntry())

    expect(instance2.logs.value).toHaveLength(1)
    expect(instance1.logs).toBe(instance2.logs)
  })
})
