import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { errorHandler } from '../middleware/errorHandler.js'

const { mockGetDictionary, mockRedisClient } = vi.hoisted(() => ({
  mockGetDictionary: vi.fn(),
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
    setex: vi.fn(),
    del: vi.fn(),
  },
}))

vi.mock('../services/drugService.js', () => ({
  getDictionary: (...args: unknown[]) => mockGetDictionary(...args),
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET',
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
    req.end()
  })
}

describe('drugs routes (public)', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    const drugsModule = await import('./drugs.js')
    const app = express()
    app.use(express.json())
    app.use('/api/drugs', drugsModule.default)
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

  it('GET /api/drugs/dictionary — cache hit: returns cached data without DB query', async () => {
    const cachedDrugs = [{ key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 }]
    mockRedisClient.get.mockResolvedValue(JSON.stringify(cachedDrugs))

    const res = await httpRequest(`${baseUrl}/api/drugs/dictionary`, 'GET')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ code: 200, data: { drugs: cachedDrugs } })
    expect(mockRedisClient.get).toHaveBeenCalledWith('cache:drug_dictionary')
    expect(mockGetDictionary).not.toHaveBeenCalled()
  })

  it('GET /api/drugs/dictionary — cache miss: queries DB, writes cache, returns data', async () => {
    const dbDrugs = [
      { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
      { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
    ]
    mockRedisClient.get.mockResolvedValue(null)
    mockGetDictionary.mockResolvedValue(dbDrugs)

    const res = await httpRequest(`${baseUrl}/api/drugs/dictionary`, 'GET')

    expect(res.status).toBe(200)
    expect(res.body).toEqual({ code: 200, data: { drugs: dbDrugs } })
    expect(mockGetDictionary).toHaveBeenCalled()
    expect(mockRedisClient.setex).toHaveBeenCalledWith(
      'cache:drug_dictionary',
      86400,
      JSON.stringify(dbDrugs),
    )
  })
})
