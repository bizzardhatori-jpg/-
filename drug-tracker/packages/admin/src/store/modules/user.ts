import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { adminLogin as apiAdminLogin, adminLogout as apiAdminLogout } from '@/api/auth'
import { router } from '@/router'

export const useUserStore = defineStore('user', () => {
  const token = ref(localStorage.getItem('admin_token') || '')
  const userInfo = ref<{ username: string; role: string } | null>(null)

  const getToken = computed(() => token.value)
  const getUserInfo = computed(() => userInfo.value)
  const isLoggedIn = computed(() => !!token.value)

  function setToken(value: string) {
    token.value = value
    localStorage.setItem('admin_token', value)
  }

  function setUserInfo(info: { username: string; role: string }) {
    userInfo.value = info
  }

  async function login(username: string, password: string) {
    const res = await apiAdminLogin(username, password)
    setToken(res.data.token)
    setUserInfo({ username: res.data.admin.username, role: 'admin' })
    router.push('/dashboard')
  }

  async function logout() {
    try {
      await apiAdminLogout()
    } catch {
      // 即使 API 调用失败也要清空本地状态
    }
    token.value = ''
    userInfo.value = null
    localStorage.removeItem('admin_token')
    router.push('/login')
  }

  return {
    token,
    userInfo,
    getToken,
    getUserInfo,
    isLoggedIn,
    setToken,
    setUserInfo,
    login,
    logout
  }
})
