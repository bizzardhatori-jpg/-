import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { errorHandler } from '../middleware/errorHandler.js'

const { mockPrisma, mockRedisClient, mockAuthMiddleware } = vi.hoisted(() => ({
  mockPrisma: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
    },
  },
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
  },
  mockAuthMiddleware: vi.fn(),
}))

vi.mock('../config/database.js', () => ({
  prisma: mockPrisma,
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../middleware/authMiddleware.js', () => ({
  authMiddleware: (...args: unknown[]) => mockAuthMiddleware(...args),
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET' | 'PUT',
  body?: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const options: http.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname,
      method,
      headers: { 'Content-Type': 'application/json' },
    }

    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body: JSON.parse(data) })
      })
    })
    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

// Helper: simulate authMiddleware for VIP user
function mockVipUser(userId = 1) {
  mockAuthMiddleware.mockImplementation((req: express.Request, _res: express.Response, next: express.NextFunction) => {
    req.user = { userId, username: 'testuser', isVip: true }
    next()
  })
}

// Helper: simulate authMiddleware for non-VIP user
function mockFreeUser(userId = 2) {
  mockAuthMiddleware.mockImplementation((req: express.Request, _res: express.Response, next: express.NextFunction) => {
    req.user = { userId, username: 'freeuser', isVip: false }
    next()
  })
}

describe('users routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    const usersModule = await import('./users.js')
    const app = express()
    app.use(express.json())
    app.use('/api/users', usersModule.default)
    app.use(errorHandler)

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address()
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`
        }
        resolve()
      })
    })
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  describe('GET /api/users/drug-template', () => {
    it('returns 403 for non-VIP user', async () => {
      mockFreeUser()

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'GET')

      expect(res.status).toBe(403)
      expect(res.body.error).toBe('VIP_REQUIRED')
    })

    it('returns cached template from Redis when cache hit', async () => {
      mockVipUser(1)
      const template = { drugs: ['dajin'], targets: ['一速'] }
      mockRedisClient.get.mockResolvedValue(JSON.stringify(template))

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'GET')

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ code: 200, data: { template } })
      expect(mockRedisClient.get).toHaveBeenCalledWith('user:1:prefs')
      expect(mockPrisma.user.findUnique).not.toHaveBeenCalled()
    })

    it('queries DB on cache miss and writes back to Redis', async () => {
      mockVipUser(1)
      const template = { drugs: ['dajin', 'jiuzhuan'], targets: ['一速', '二速'] }
      mockRedisClient.get.mockResolvedValue(null)
      mockPrisma.user.findUnique.mockResolvedValue({ drugTemplate: template })

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'GET')

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ code: 200, data: { template } })
      expect(mockPrisma.user.findUnique).toHaveBeenCalledWith({
        where: { id: 1 },
        select: { drugTemplate: true },
      })
      expect(mockRedisClient.set).toHaveBeenCalledWith(
        'user:1:prefs',
        JSON.stringify(template),
        'EX',
        7 * 24 * 3600,
      )
    })

    it('returns null when user has no template (cache miss + DB null)', async () => {
      mockVipUser(1)
      mockRedisClient.get.mockResolvedValue(null)
      mockPrisma.user.findUnique.mockResolvedValue({ drugTemplate: null })

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'GET')

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ code: 200, data: { template: null } })
      // Should NOT write null to Redis
      expect(mockRedisClient.set).not.toHaveBeenCalled()
    })
  })

  describe('PUT /api/users/drug-template', () => {
    it('returns 403 for non-VIP user', async () => {
      mockFreeUser()

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'PUT', {
        drugs: ['dajin'],
        targets: ['一速'],
      })

      expect(res.status).toBe(403)
      expect(res.body.error).toBe('VIP_REQUIRED')
    })

    it('saves template to MySQL and Redis for VIP user', async () => {
      mockVipUser(1)
      mockPrisma.user.update.mockResolvedValue({})
      mockRedisClient.set.mockResolvedValue('OK')

      const template = { drugs: ['dajin', 'jiuzhuan'], targets: ['一速', '二速'] }
      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'PUT', template)

      expect(res.status).toBe(200)
      expect(res.body).toEqual({ code: 200, data: { message: '模板已保存' } })

      expect(mockPrisma.user.update).toHaveBeenCalledWith({
        where: { id: 1 },
        data: { drugTemplate: template },
      })
      expect(mockRedisClient.set).toHaveBeenCalledWith(
        'user:1:prefs',
        JSON.stringify(template),
        'EX',
        7 * 24 * 3600,
      )
    })

    it('returns 400 when drugs is not an array', async () => {
      mockVipUser(1)

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'PUT', {
        drugs: 'not-array',
        targets: ['一速'],
      })

      expect(res.status).toBe(400)
      expect(res.body.error).toBe('VALIDATION_ERROR')
    })

    it('returns 400 when drugs exceeds max length', async () => {
      mockVipUser(1)
      const tooManyDrugs = Array.from({ length: 21 }, (_, i) => `drug${i}`)

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'PUT', {
        drugs: tooManyDrugs,
        targets: ['一速'],
      })

      expect(res.status).toBe(400)
      expect(res.body.error).toBe('VALIDATION_ERROR')
    })

    it('returns 400 when targets exceeds max length', async () => {
      mockVipUser(1)
      const tooManyTargets = Array.from({ length: 11 }, (_, i) => `target${i}`)

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'PUT', {
        drugs: ['dajin'],
        targets: tooManyTargets,
      })

      expect(res.status).toBe(400)
      expect(res.body.error).toBe('VALIDATION_ERROR')
    })

    it('returns 400 when drugs contains non-string elements', async () => {
      mockVipUser(1)

      const res = await httpRequest(`${baseUrl}/api/users/drug-template`, 'PUT', {
        drugs: [123, 'dajin'],
        targets: ['一速'],
      })

      expect(res.status).toBe(400)
      expect(res.body.error).toBe('VALIDATION_ERROR')
    })
  })
})
