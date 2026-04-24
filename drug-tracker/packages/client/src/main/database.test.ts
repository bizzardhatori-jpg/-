// @vitest-environment node
import { describe, it, expect, beforeEach, vi } from 'vitest'

const {
  mockRun, mockGet, mockAll, mockPrepare, mockExec, mockPragma, mockHandle
} = vi.hoisted(() => {
  const mockRun = vi.fn().mockReturnValue({ lastInsertRowid: 1 })
  const mockGet = vi.fn()
  const mockAll = vi.fn()
  const mockPrepare = vi.fn().mockReturnValue({ run: mockRun, get: mockGet, all: mockAll })
  const mockExec = vi.fn()
  const mockPragma = vi.fn()
  const mockHandle = vi.fn()
  return { mockRun, mockGet, mockAll, mockPrepare, mockExec, mockPragma, mockHandle }
})

vi.mock('better-sqlite3', () => {
  return {
    default: function () {
      return {
        pragma: mockPragma,
        exec: mockExec,
        prepare: mockPrepare,
      }
    },
  }
})

vi.mock('electron', () => ({
  app: {
    getPath: vi.fn(() => '/mock/userData')
  },
  ipcMain: {
    handle: mockHandle,
  }
}))

vi.mock('electron-log/main', () => ({
  default: {
    info: vi.fn()
  }
}))

import { initDatabase } from './database'

describe('database', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    // Re-set default return values after clearAllMocks
    mockRun.mockReturnValue({ lastInsertRowid: 1 })
    mockPrepare.mockReturnValue({ run: mockRun, get: mockGet, all: mockAll })
  })

  it('initDatabase 创建数据库并启用 WAL 模式', () => {
    initDatabase()
    expect(mockPragma).toHaveBeenCalledWith('journal_mode = WAL')
  })

  it('initDatabase 创建 round_history 表', () => {
    initDatabase()
    expect(mockExec).toHaveBeenCalledWith(expect.stringContaining('CREATE TABLE IF NOT EXISTS round_history'))
  })

  it('initDatabase 创建时间戳索引', () => {
    initDatabase()
    expect(mockExec).toHaveBeenCalledWith(expect.stringContaining('CREATE INDEX IF NOT EXISTS idx_round_history_timestamp'))
  })

  it('initDatabase 注册三个 IPC handlers', () => {
    initDatabase()
    const channels = mockHandle.mock.calls.map((call: unknown[]) => call[0])
    expect(channels).toContain('history:save-round')
    expect(channels).toContain('history:get-list')
    expect(channels).toContain('history:get-detail')
  })

  it('history:save-round handler 正确插入数据', () => {
    initDatabase()

    const saveHandler = mockHandle.mock.calls.find(
      (call: unknown[]) => call[0] === 'history:save-round'
    )[1] as (_event: unknown, data: Record<string, string>) => { id: number }

    const data = {
      roomId: '8866',
      timestamp: '2026-03-20T15:30:00.000Z',
      gridData: '{"0:dajin":"3"}',
      targetNames: '["一速","二速"]',
      drugNames: '[{"key":"dajin","name":"大金"}]'
    }

    const result = saveHandler(null, data)

    expect(mockPrepare).toHaveBeenCalledWith(
      'INSERT INTO round_history (roomId, timestamp, gridData, targetNames, drugNames) VALUES (?, ?, ?, ?, ?)'
    )
    expect(mockRun).toHaveBeenCalledWith('8866', '2026-03-20T15:30:00.000Z', '{"0:dajin":"3"}', '["一速","二速"]', '[{"key":"dajin","name":"大金"}]')
    expect(result).toEqual({ id: 1 })
  })

  it('history:get-list handler 按分页查询', () => {
    mockAll.mockReturnValue([
      { id: 1, roomId: '8866', timestamp: '2026-03-20T15:30:00.000Z', targetNames: '["一速"]' }
    ])
    mockGet.mockReturnValue({ count: 5 })

    initDatabase()

    const listHandler = mockHandle.mock.calls.find(
      (call: unknown[]) => call[0] === 'history:get-list'
    )[1] as (_event: unknown, page: number, pageSize: number) => { rows: unknown[]; total: number }

    const result = listHandler(null, 1, 20)

    expect(mockAll).toHaveBeenCalledWith(20, 0)
    expect(result.total).toBe(5)
  })

  it('history:get-detail handler 返回完整记录', () => {
    const mockRow = {
      id: 1, roomId: '8866', timestamp: '2026-03-20T15:30:00.000Z',
      gridData: '{"0:dajin":"3"}', targetNames: '["一速"]', drugNames: '[]'
    }
    mockGet.mockReturnValue(mockRow)

    initDatabase()

    const detailHandler = mockHandle.mock.calls.find(
      (call: unknown[]) => call[0] === 'history:get-detail'
    )[1] as (_event: unknown, id: number) => unknown

    const result = detailHandler(null, 1)

    expect(mockGet).toHaveBeenCalledWith(1)
    expect(result).toEqual(mockRow)
  })

  it('history:get-detail 不存在的 id 返回 null', () => {
    mockGet.mockReturnValue(undefined)

    initDatabase()

    const detailHandler = mockHandle.mock.calls.find(
      (call: unknown[]) => call[0] === 'history:get-detail'
    )[1] as (_event: unknown, id: number) => unknown

    const result = detailHandler(null, 999)

    expect(result).toBeNull()
  })
})
