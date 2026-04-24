import { describe, it, expect, vi, afterEach } from 'vitest'

describe('dateUtils', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('startOfTodayCST should return a Date at midnight CST', async () => {
    const { startOfTodayCST } = await import('./dateUtils.js')
    const result = startOfTodayCST()
    expect(result).toBeInstanceOf(Date)
    // 应该是今天或昨天的某个整点（UTC 偏移 -8 小时）
    expect(result.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('startOfWeekCST should return a Date on Monday at midnight CST', async () => {
    const { startOfWeekCST } = await import('./dateUtils.js')
    const result = startOfWeekCST()
    expect(result).toBeInstanceOf(Date)
    expect(result.getTime()).toBeLessThanOrEqual(Date.now())
  })

  it('todayStrCST should return YYYY-MM-DD format string', async () => {
    const { todayStrCST } = await import('./dateUtils.js')
    const result = todayStrCST()
    expect(result).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })
})
