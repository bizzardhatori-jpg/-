import { describe, it, expect, vi, beforeEach } from 'vitest'

const {
  mockRedisClient,
  mockGetIO,
  mockPrismaUser,
  mockPrismaCdkCode,
  mockStartOfWeekCST,
  mockTodayStrCST,
} = vi.hoisted(() => ({
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn().mockResolvedValue('OK'),
    scan: vi.fn(),
    pfcount: vi.fn(),
    lrange: vi.fn(),
  },
  mockGetIO: vi.fn(),
  mockPrismaUser: {
    count: vi.fn(),
    findMany: vi.fn(),
  },
  mockPrismaCdkCode: {
    count: vi.fn(),
  },
  mockStartOfWeekCST: vi.fn(() => new Date('2026-03-23T00:00:00+08:00')),
  mockTodayStrCST: vi.fn(() => '2026-03-23'),
}))

vi.mock('../config/database.js', () => ({
  prisma: {
    user: mockPrismaUser,
    cdkCode: mockPrismaCdkCode,
  },
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../config/socketInstance.js', () => ({
  getIO: () => mockGetIO(),
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('../utils/dateUtils.js', () => ({
  startOfWeekCST: () => mockStartOfWeekCST(),
  todayStrCST: () => mockTodayStrCST(),
}))

import { getRealtimeStats, getDashboardStats } from './adminDashboardService.js'

describe('adminDashboardService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('getRealtimeStats', () => {
    it('should return onlineUsers + activeRooms when cache miss', async () => {
      mockRedisClient.get.mockResolvedValue(null)
      mockGetIO.mockReturnValue({ engine: { clientsCount: 42 } })
      mockRedisClient.scan.mockResolvedValue(['0', ['room:1:meta', 'room:2:meta']])

      const result = await getRealtimeStats()

      expect(result).toEqual({ onlineUsers: 42, activeRooms: 2 })
      expect(mockRedisClient.set).toHaveBeenCalledWith(
        'dashboard:realtime_stats',
        JSON.stringify({ onlineUsers: 42, activeRooms: 2 }),
        'EX',
        8
      )
    })

    it('should return cached data when cache hit', async () => {
      mockRedisClient.get.mockResolvedValue(JSON.stringify({ onlineUsers: 10, activeRooms: 3 }))

      const result = await getRealtimeStats()

      expect(result).toEqual({ onlineUsers: 10, activeRooms: 3 })
      expect(mockGetIO).not.toHaveBeenCalled()
      expect(mockRedisClient.scan).not.toHaveBeenCalled()
    })

    it('should return activeRooms=0 when no rooms', async () => {
      mockRedisClient.get.mockResolvedValue(null)
      mockGetIO.mockReturnValue({ engine: { clientsCount: 0 } })
      mockRedisClient.scan.mockResolvedValue(['0', []])

      const result = await getRealtimeStats()

      expect(result).toEqual({ onlineUsers: 0, activeRooms: 0 })
    })
  })

  describe('getDashboardStats', () => {
    function setupDefaultMocks() {
      mockRedisClient.pfcount.mockResolvedValue(100)
      mockPrismaUser.count.mockResolvedValue(15)
      mockPrismaCdkCode.count
        .mockResolvedValueOnce(200) // total generated
        .mockResolvedValueOnce(50)  // total used
      mockPrismaUser.findMany.mockResolvedValue([])
      mockRedisClient.lrange.mockResolvedValue([])
    }

    it('should return dau from PFCOUNT', async () => {
      setupDefaultMocks()
      mockRedisClient.pfcount.mockResolvedValue(88)

      const result = await getDashboardStats()

      expect(result.dau).toBe(88)
      expect(mockRedisClient.pfcount).toHaveBeenCalledWith('dau:2026-03-23')
    })

    it('should return dau=0 when DAU key does not exist', async () => {
      setupDefaultMocks()
      mockRedisClient.pfcount.mockResolvedValue(0)

      const result = await getDashboardStats()

      expect(result.dau).toBe(0)
    })

    it('should return weeklyNewUsers', async () => {
      setupDefaultMocks()
      mockPrismaUser.count.mockResolvedValue(25)

      const result = await getDashboardStats()

      expect(result.weeklyNewUsers).toBe(25)
    })

    it('should calculate cdkRedemptionRate correctly', async () => {
      setupDefaultMocks()
      // 200 total, 50 used → 25%
      const result = await getDashboardStats()

      expect(result.cdkRedemptionRate).toBe(25)
      expect(result.cdkTotalGenerated).toBe(200)
      expect(result.cdkTotalUsed).toBe(50)
    })

    it('should return cdkRedemptionRate=0 when no CDKs generated', async () => {
      mockRedisClient.pfcount.mockResolvedValue(0)
      mockPrismaUser.count.mockResolvedValue(0)
      mockPrismaCdkCode.count
        .mockResolvedValueOnce(0) // total generated
        .mockResolvedValueOnce(0) // total used
      mockPrismaUser.findMany.mockResolvedValue([])
      mockRedisClient.lrange.mockResolvedValue([])

      const result = await getDashboardStats()

      expect(result.cdkRedemptionRate).toBe(0)
    })

    it('should return expiringVips list', async () => {
      setupDefaultMocks()
      mockPrismaUser.findMany.mockResolvedValue([
        { id: 1, username: 'vipuser', vipExpireAt: new Date('2026-03-25T00:00:00Z') },
      ])

      const result = await getDashboardStats()

      expect(result.expiringVips).toHaveLength(1)
      expect(result.expiringVips[0]).toEqual({
        userId: 1,
        username: 'vipuser',
        vipExpireAt: '2026-03-25T00:00:00.000Z',
      })
    })

    it('should return empty expiringVips when none', async () => {
      setupDefaultMocks()

      const result = await getDashboardStats()

      expect(result.expiringVips).toEqual([])
    })

    it('should parse anomalousLogins from risk alert queue', async () => {
      setupDefaultMocks()
      const alertData = JSON.stringify({
        userId: 5,
        username: 'suspect',
        ipCount: 3,
        ips: ['10.0.0.1', '10.0.0.2', '10.0.0.3'],
        latestAt: '2026-03-23T10:00:00.000Z',
      })
      mockRedisClient.lrange.mockResolvedValue([alertData])

      const result = await getDashboardStats()

      expect(result.anomalousLogins).toHaveLength(1)
      expect(result.anomalousLogins[0].username).toBe('suspect')
      expect(result.anomalousLogins[0].ipCount).toBe(3)
    })

    it('should return empty anomalousLogins when alert queue is empty', async () => {
      setupDefaultMocks()

      const result = await getDashboardStats()

      expect(result.anomalousLogins).toEqual([])
    })
  })
})
