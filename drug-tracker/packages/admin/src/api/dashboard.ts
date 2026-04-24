import request from './index'

export interface RealtimeStats {
  onlineUsers: number
  activeRooms: number
}

export interface ExpiringVip {
  userId: number
  username: string
  vipExpireAt: string
}

export interface AnomalousLogin {
  userId: number
  username: string
  ipCount: number
  ips: string[]
  latestAt: string
}

export interface DashboardStats {
  dau: number
  weeklyNewUsers: number
  cdkRedemptionRate: number
  cdkTotalGenerated: number
  cdkTotalUsed: number
  expiringVips: ExpiringVip[]
  anomalousLogins: AnomalousLogin[]
}

// 实时监控数据（高频轮询）
export function getRealtimeStats() {
  return request.get('/admin/dashboard/realtime')
}

// 全量统计数据（页面加载时调用一次）
export function getDashboardStats() {
  return request.get('/admin/dashboard/stats')
}
