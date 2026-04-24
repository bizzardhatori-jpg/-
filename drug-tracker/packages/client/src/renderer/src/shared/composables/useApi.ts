import axios from 'axios'
import type { ApiError } from '@drug-tracker/shared'
import { useAuthStore } from '@/stores/auth'
import router from '@/router'

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' }
})

// 请求拦截器：注入 Authorization header
apiClient.interceptors.request.use((config) => {
  const authStore = useAuthStore()
  if (authStore.token) {
    config.headers.Authorization = `Bearer ${authStore.token}`
  }
  return config
})

// 响应拦截器：提取错误信息 + 401 全局处理
apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const authStore = useAuthStore()
      authStore.clearAuth()
      router.replace('/login')
    }
    const apiError: ApiError | undefined = error.response?.data
    error.message = apiError?.message || '网络连接失败，请检查服务器状态'
    return Promise.reject(error)
  }
)

export function useApi() {
  return apiClient
}

export { apiClient }
