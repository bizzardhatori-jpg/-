/** 用户角色 */
export enum UserRole {
  USER = 'user',
  VIP = 'vip',
  ADMIN = 'admin',
}

/** VIP 状态 */
export interface VipStatus {
  isVip: boolean
  expireAt: string | null  // ISO 8601，null = 非 VIP
}

/** 用户基础信息（骨架，Epic 2 填充完整字段） */
export interface User {
  userId: number
  username: string
  role: UserRole
  vipStatus: VipStatus
  createdAt: string        // ISO 8601
}
