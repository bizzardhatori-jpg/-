import { createRouter, createMemoryHistory } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useConfigStore } from '@/stores/config'

const router = createRouter({
  history: createMemoryHistory(),
  routes: [
    {
      path: '/',
      redirect: '/login'
    },
    {
      path: '/login',
      name: 'Login',
      component: () => import('@/features/auth/AuthPage.vue'),
      meta: { requiresAuth: false }
    },
    {
      path: '/lobby',
      name: 'Lobby',
      component: () => import('@/features/room/LobbyPage.vue'),
      meta: { requiresAuth: true }
    },
    {
      path: '/battle',
      name: 'Battle',
      component: () => import('@/features/drug-grid/BattlePage.vue'),
      meta: { requiresAuth: true },
      beforeEnter: async (_to, _from, next) => {
        const configStore = useConfigStore()
        await configStore.fetchDictionaryWithTimeout(2000)
        next()
      }
    },
    {
      path: '/history',
      name: 'History',
      component: () => import('@/features/history/HistoryPage.vue'),
      meta: { requiresAuth: true }
    }
  ]
})

router.beforeEach((to, _from, next) => {
  const authStore = useAuthStore()
  if (to.meta.requiresAuth && !authStore.isAuthenticated) {
    next('/login')
  } else if (to.path === '/login' && authStore.isAuthenticated) {
    next('/lobby')
  } else {
    next()
  }
})

export default router
