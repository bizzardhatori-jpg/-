import request from './index'

export interface UserListItem {
  id: number
  username: string
  isVip: boolean
  vipExpireAt: string | null
  lastLoginAt: string | null
  createdAt: string
}

export interface ListUsersParams {
  page: number
  pageSize: number
  username?: string
}

interface ListUsersResponse {
  code: 200
  data: {
    items: UserListItem[]
    total: number
    page: number
    pageSize: number
  }
}

// 用户分页列表
export function listUsers(params: ListUsersParams): Promise<ListUsersResponse> {
  return request.get('/admin/users', { params })
}

interface BanVipResponse {
  code: 200
  data: {
    userId: number
    username: string
  }
}

// 封停 VIP
export function banVip(userId: number): Promise<BanVipResponse> {
  return request.put(`/admin/users/${userId}/ban-vip`)
}
