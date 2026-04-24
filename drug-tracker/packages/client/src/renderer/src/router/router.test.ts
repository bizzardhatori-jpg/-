import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { createRouter, createMemoryHistory } from 'vue-router'
import { createApp, defineComponent } from 'vue'
import { useAuthStore } from '@/stores/auth'

// Mock window.electron.tokenStorage for auth store
const mockTokenStorage = {
  save: vi.fn(),
  load: vi.fn(),
  clear: vi.fn()
}

Object.defineProperty(globalThis, 'window', {
  value: {
    electron: {
      tokenStorage: mockTokenStorage
    }
  },
  writable: true
})

// Helper: create JWT token
function createTestJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = btoa(JSON.stringify(payload))
  return `${header}.${body}.fake-signature`
}

const DummyComponent = defineComponent({ template: '<div>Page</div>' })

function createTestRouter() {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/', redirect: '/login' },
      { path: '/login', name: 'Login', component: DummyComponent, meta: { requiresAuth: false } },
      { path: '/lobby', name: 'Lobby', component: DummyComponent, meta: { requiresAuth: true } },
      { path: '/battle', name: 'Battle', component: DummyComponent, meta: { requiresAuth: true } }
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

  return router
}

describe('Router Guards', () => {
  let pinia: ReturnType<typeof createPinia>

  beforeEach(() => {
    pinia = createPinia()
    setActivePinia(pinia)
    vi.clearAllMocks()
  })

  it('redirects unauthenticated user from /lobby to /login', async () => {
    const router = createTestRouter()
    const app = createApp(DummyComponent)
    app.use(pinia)
    app.use(router)

    await router.push('/lobby')
    await router.isReady()

    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('redirects unauthenticated user from /battle to /login', async () => {
    const router = createTestRouter()
    const app = createApp(DummyComponent)
    app.use(pinia)
    app.use(router)

    await router.push('/battle')
    await router.isReady()

    expect(router.currentRoute.value.path).toBe('/login')
  })

  it('allows authenticated user to access /lobby', async () => {
    const router = createTestRouter()
    const app = createApp(DummyComponent)
    app.use(pinia)
    app.use(router)

    const authStore = useAuthStore()
    const futureExp = Math.floor(Date.now() / 1000) + 86400
    authStore.token = createTestJwt({ userId: 1, username: 'test', isVip: false, exp: futureExp })
    authStore.user = { id: 1, username: 'test', isVip: false, vipExpireAt: null }

    await router.push('/lobby')
    await router.isReady()

    expect(router.currentRoute.value.path).toBe('/lobby')
  })

  it('redirects authenticated user from /login to /lobby', async () => {
    const router = createTestRouter()
    const app = createApp(DummyComponent)
    app.use(pinia)
    app.use(router)

    const authStore = useAuthStore()
    const futureExp = Math.floor(Date.now() / 1000) + 86400
    authStore.token = createTestJwt({ userId: 1, username: 'test', isVip: false, exp: futureExp })
    authStore.user = { id: 1, username: 'test', isVip: false, vipExpireAt: null }

    await router.push('/login')
    await router.isReady()

    expect(router.currentRoute.value.path).toBe('/lobby')
  })

  it('allows unauthenticated user to access /login', async () => {
    const router = createTestRouter()
    const app = createApp(DummyComponent)
    app.use(pinia)
    app.use(router)

    await router.push('/login')
    await router.isReady()

    expect(router.currentRoute.value.path).toBe('/login')
  })
})
