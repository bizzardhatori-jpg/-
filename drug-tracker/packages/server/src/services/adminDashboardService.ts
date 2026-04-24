import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { getIO } from '../config/socketInstance.js'
import { startOfWeekCST, todayStrCST } from '../utils/dateUtils.js'

// ========== 实时监控（带 8 秒短缓存） ==========

interface RealtimeStats {
  onlineUsers: number
  activeRooms: number
}

export async function getRealtimeStats(): Promise<RealtimeStats> {
  const cacheKey = 'dashboard:realtime_stats'
  const cached = await redisClient.get(cacheKey)
  if (cached) {
    return JSON.parse(cached) as RealtimeStats
  }

  // 1. 在线并发人数 — Socket.io Engine 层连接计数
  const io = getIO()
  const onlineUsers = io.engine.clientsCount

  // 2. 活跃房间数 — SCAN 计数（不加载数据）
  let activeRooms = 0
  let cursor = '0'
  do {
    const [nextCursor, keys] = await redisClient.scan(
      cursor, 'MATCH', 'room:*:meta', 'COUNT', 200
    )
    cursor = nextCursor
    activeRooms += keys.length
  } while (cursor !== '0')

  const result: RealtimeStats = { onlineUsers, activeRooms }

  // 写入短缓存：8 秒过期
  await redisClient.set(cacheKey, JSON.stringify(result), 'EX', 8)

  return result
}

// ========== 全量统计 ==========

interface ExpiringVip {
  userId: number
  username: string
  vipExpireAt: string
}

interface AnomalousLogin {
  userId: number
  username: string
  ipCount: number
  ips: string[]
  latestAt: string
}

interface DashboardStats {
  dau: number
  weeklyNewUsers: number
  cdkRedemptionRate: number
  cdkTotalGenerated: number
  cdkTotalUsed: number
  expiringVips: ExpiringVip[]
  anomalousLogins: AnomalousLogin[]
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const now = new Date()
  const weekStart = startOfWeekCST()
  const threeDaysLater = new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)
  const dauKey = `dau:${todayStrCST()}`

  const [
    dau,
    weeklyNewUsers,
    cdkTotalGenerated,
    cdkTotalUsed,
    expiringVips,
    riskAlertsRaw,
  ] = await Promise.all([
    redisClient.pfcount(dauKey),
    prisma.user.count({
      where: { createdAt: { gte: weekStart } },
    }),
    prisma.cdkCode.count(),
    prisma.cdkCode.count({
      where: { status: 'used' },
    }),
    prisma.user.findMany({
      where: {
        isVip: true,
        vipExpireAt: { gte: now, lte: threeDaysLater },
      },
      select: { id: true, username: true, vipExpireAt: true },
      orderBy: { vipExpireAt: 'asc' },
    }),
    redisClient.lrange('dashboard:risk_alerts', 0, -1),
  ])

  const cdkRedemptionRate = cdkTotalGenerated > 0
    ? Math.round((cdkTotalUsed / cdkTotalGenerated) * 10000) / 100
    : 0

  const formattedExpiringVips: ExpiringVip[] = expiringVips.map(v => ({
    userId: v.id,
    username: v.username,
    vipExpireAt: v.vipExpireAt!.toISOString(),
  }))

  const anomalousLogins: AnomalousLogin[] = riskAlertsRaw.map(raw => {
    return JSON.parse(raw) as AnomalousLogin
  })

  return {
    dau,
    weeklyNewUsers,
    cdkRedemptionRate,
    cdkTotalGenerated,
    cdkTotalUsed,
    expiringVips: formattedExpiringVips,
    anomalousLogins,
  }
}
