import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useAuthStore } from './auth'

// Mock apiClient
const mockPost = vi.fn()
vi.mock('@/shared/composables/useApi', () => ({
  apiClient: {
    post: (...args: unknown[]) => mockPost(...args)
  }
}))

// Mock window.electron.tokenStorage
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

// Helper: create a JWT token with given payload
function createTestJwt(payload: Record<string, unknown>): string {
  const header = btoa(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const body = btoa(JSON.stringify(payload))
  return `${header}.${body}.fake-signature`
}

describe('auth store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
  })

  describe('initial state', () => {
    it('starts with null token and user', () => {
      const store = useAuthStore()
      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(store.isAuthenticated).toBe(false)
      expect(store.isVip).toBe(false)
      expect(store.userId).toBeNull()
    })
  })

  describe('login', () => {
    it('stores token and user on successful login', async () => {
      const token = createTestJwt({ userId: 1, username: 'player001', isVip: true, exp: Math.floor(Date.now() / 1000) + 86400 })
      const user = { id: 1, username: 'player001', isVip: true, vipExpireAt: '2026-04-15T00:00:00.000Z' }

      mockPost.mockResolvedValue({
        data: { code: 200, data: { token, user } }
      })

      const store = useAuthStore()
      await store.login('player001', 'abc123')

      expect(mockPost).toHaveBeenCalledWith('/api/auth/login', {
        username: 'player001',
        password: 'abc123'
      })
      expect(store.token).toBe(token)
      expect(store.user).toEqual(user)
      expect(store.isAuthenticated).toBe(true)
      expect(store.isVip).toBe(true)
      expect(store.userId).toBe(1)
    })

    it('saves to Electron storage after login', async () => {
      const token = createTestJwt({ userId: 1, username: 'player001', isVip: false, exp: Math.floor(Date.now() / 1000) + 86400 })
      const user = { id: 1, username: 'player001', isVip: false, vipExpireAt: null }

      mockPost.mockResolvedValue({
        data: { code: 200, data: { token, user } }
      })

      const store = useAuthStore()
      await store.login('player001', 'abc123')

      expect(mockTokenStorage.save).toHaveBeenCalledWith(
        JSON.stringify({ token, user })
      )
    })
  })

  describe('isAuthenticated', () => {
    it('returns true for non-expired token', () => {
      const store = useAuthStore()
      const futureExp = Math.floor(Date.now() / 1000) + 86400
      store.token = createTestJwt({ userId: 1, username: 'test', isVip: false, exp: futureExp })

      expect(store.isAuthenticated).toBe(true)
    })

    it('returns false for expired token', () => {
      const store = useAuthStore()
      const pastExp = Math.floor(Date.now() / 1000) - 100
      store.token = createTestJwt({ userId: 1, username: 'test', isVip: false, exp: pastExp })

      expect(store.isAuthenticated).toBe(false)
    })

    it('returns false when token is null', () => {
      const store = useAuthStore()
      expect(store.isAuthenticated).toBe(false)
    })
  })

  describe('clearAuth', () => {
    it('clears token and user from memory and storage', async () => {
      const store = useAuthStore()
      store.token = 'some-token'
      store.user = { id: 1, username: 'test', isVip: false, vipExpireAt: null }

      await store.clearAuth()

      expect(store.token).toBeNull()
      expect(store.user).toBeNull()
      expect(mockTokenStorage.clear).toHaveBeenCalled()
    })
  })

  describe('loadFromStorage', () => {
    it('loads valid non-expired token from storage', async () => {
      const futureExp = Math.floor(Date.now() / 1000) + 86400
      const token = createTestJwt({ userId: 1, username: 'player001', isVip: true, exp: futureExp })
      const user = { id: 1, username: 'player001', isVip: true, vipExpireAt: '2026-04-15T00:00:00.000Z' }

      mockTokenStorage.load.mockResolvedValue(JSON.stringify({ token, user }))

      const store = useAuthStore()
      const result = await store.loadFromStorage()

      expect(result).toBe(true)
      expect(store.token).toBe(token)
      expect(store.user).toEqual(user)
    })

    it('returns false and clears storage for expired token', async () => {
      const pastExp = Math.floor(Date.now() / 1000) - 100
      const token = createTestJwt({ userId: 1, username: 'player001', isVip: false, exp: pastExp })
      const user = { id: 1, username: 'player001', isVip: false, vipExpireAt: null }

      mockTokenStorage.load.mockResolvedValue(JSON.stringify({ token, user }))

      const store = useAuthStore()
      const result = await store.loadFromStorage()

      expect(result).toBe(false)
      expect(store.token).toBeNull()
      expect(mockTokenStorage.clear).toHaveBeenCalled()
    })

    it('returns false when no data in storage', async () => {
      mockTokenStorage.load.mockResolvedValue(null)

      const store = useAuthStore()
      const result = await store.loadFromStorage()

      expect(result).toBe(false)
      expect(store.token).toBeNull()
    })

    it('returns false on storage error', async () => {
      mockTokenStorage.load.mockRejectedValue(new Error('IPC error'))

      const store = useAuthStore()
      const result = await store.loadFromStorage()

      expect(result).toBe(false)
    })
  })

  describe('activateCdk', () => {
    it('updates token, user VIP info, and persists to storage', async () => {
      const store = useAuthStore()
      // Set initial state (logged-in, non-VIP user)
      const oldToken = createTestJwt({ userId: 1, username: 'player001', isVip: false, exp: Math.floor(Date.now() / 1000) + 86400 })
      store.token = oldToken
      store.user = { id: 1, username: 'player001', isVip: false, vipExpireAt: null }

      const newToken = createTestJwt({ userId: 1, username: 'player001', isVip: true, exp: Math.floor(Date.now() / 1000) + 86400 })
      const vipExpireAt = '2026-04-16T12:00:00.000Z'

      mockPost.mockResolvedValue({
        data: { code: 200, data: { token: newToken, isVip: true, vipExpireAt } }
      })

      await store.activateCdk('ABCD-1234')

      expect(mockPost).toHaveBeenCalledWith('/api/auth/activate-cdk', { cdkCode: 'ABCD-1234' })
      expect(store.token).toBe(newToken)
      expect(store.user?.isVip).toBe(true)
      expect(store.user?.vipExpireAt).toBe(vipExpireAt)
      expect(mockTokenStorage.save).toHaveBeenCalled()
    })

    it('propagates API errors', async () => {
      const store = useAuthStore()
      store.token = 'some-token'
      store.user = { id: 1, username: 'test', isVip: false, vipExpireAt: null }

      mockPost.mockRejectedValue(new Error('该卡密已被使用'))

      await expect(store.activateCdk('USED-CODE')).rejects.toThrow('该卡密已被使用')
    })
  })

  describe('VIP computed getters', () => {
    it('vipExpireAt returns null when no user', () => {
      const store = useAuthStore()
      expect(store.vipExpireAt).toBeNull()
    })

    it('vipExpireAt returns user vipExpireAt value', () => {
      const store = useAuthStore()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: '2026-04-16T12:00:00.000Z' }
      expect(store.vipExpireAt).toBe('2026-04-16T12:00:00.000Z')
    })

    it('vipRemainingDays returns 0 when no user', () => {
      const store = useAuthStore()
      expect(store.vipRemainingDays).toBe(0)
    })

    it('vipRemainingDays returns positive days for future expiry', () => {
      const store = useAuthStore()
      const futureDate = new Date(Date.now() + 10 * 86400000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: futureDate }
      // Should be 9 or 10 depending on time of day (floor)
      expect(store.vipRemainingDays).toBeGreaterThanOrEqual(9)
      expect(store.vipRemainingDays).toBeLessThanOrEqual(10)
    })

    it('vipRemainingDays returns 0 for expired VIP', () => {
      const store = useAuthStore()
      const pastDate = new Date(Date.now() - 86400000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: pastDate }
      expect(store.vipRemainingDays).toBe(0)
    })

    it('isVipExpired returns false when no vipExpireAt', () => {
      const store = useAuthStore()
      store.user = { id: 1, username: 'test', isVip: false, vipExpireAt: null }
      expect(store.isVipExpired).toBe(false)
    })

    it('isVipExpired returns true when vipExpireAt is in the past', () => {
      const store = useAuthStore()
      const pastDate = new Date(Date.now() - 86400000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: pastDate }
      expect(store.isVipExpired).toBe(true)
    })

    it('isVipExpired returns false when vipExpireAt is in the future', () => {
      const store = useAuthStore()
      const futureDate = new Date(Date.now() + 86400000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: futureDate }
      expect(store.isVipExpired).toBe(false)
    })

    it('vipDisplayStatus shows "剩余 X 天" for multiple days remaining', () => {
      const store = useAuthStore()
      const futureDate = new Date(Date.now() + 10 * 86400000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: futureDate }
      expect(store.vipDisplayStatus).toMatch(/剩余 \d+ 天/)
    })

    it('vipDisplayStatus shows "剩余不足 1 天" when less than 1 day remaining', () => {
      const store = useAuthStore()
      // 12 hours from now
      const soonDate = new Date(Date.now() + 12 * 3600000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: soonDate }
      expect(store.vipDisplayStatus).toBe('剩余不足 1 天')
    })

    it('vipDisplayStatus shows "已过期" for expired VIP', () => {
      const store = useAuthStore()
      const pastDate = new Date(Date.now() - 86400000).toISOString()
      store.user = { id: 1, username: 'test', isVip: true, vipExpireAt: pastDate }
      expect(store.vipDisplayStatus).toBe('已过期')
    })

    it('vipDisplayStatus shows "已过期" when no vipExpireAt', () => {
      const store = useAuthStore()
      store.user = { id: 1, username: 'test', isVip: false, vipExpireAt: null }
      expect(store.vipDisplayStatus).toBe('已过期')
    })
  })
})
