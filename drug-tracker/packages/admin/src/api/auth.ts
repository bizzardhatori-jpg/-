import request from './index'

interface AdminLoginResponse {
  code: 200
  data: {
    token: string
    admin: { id: number; username: string }
  }
}

export function adminLogin(username: string, password: string): Promise<AdminLoginResponse> {
  return request.post('/admin/auth/login', { username, password })
}

export function adminLogout(): Promise<{ code: 200; data: { message: string } }> {
  return request.post('/admin/auth/logout')
}
