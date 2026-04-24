import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response } from 'express'
import { AppError } from './errorHandler.js'

const { mockRedisClient } = vi.hoisted(() => ({
  mockRedisClient: {
    incr: vi.fn(),
    expire: vi.fn(),
  },
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

import { registerRateLimiter } from './rateLimiter.js'

function createMockReqRes(ip = '127.0.0.1') {
  const req = { ip, headers: {} } as unknown as Request
  const res = {} as Response
  return { req, res }
}

describe('registerRateLimiter', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should allow request when under limit', async () => {
    mockRedisClient.incr.mockResolvedValue(1)
    mockRedisClient.expire.mockResolvedValue(1)
    const { req, res } = createMockReqRes()
    const next = vi.fn()

    await registerRateLimiter(req, res, next)

    expect(next).toHaveBeenCalledWith()
    expect(mockRedisClient.incr).toHaveBeenCalledWith('ratelimit:register:127.0.0.1')
    expect(mockRedisClient.expire).toHaveBeenCalled()
  })

  it('should set TTL only on first request (count === 1)', async () => {
    mockRedisClient.incr.mockResolvedValue(5)
    const { req, res } = createMockReqRes()
    const next = vi.fn()

    await registerRateLimiter(req, res, next)

    expect(next).toHaveBeenCalledWith()
    expect(mockRedisClient.expire).not.toHaveBeenCalled()
  })

  it('should reject request when over limit (count > 10)', async () => {
    mockRedisClient.incr.mockResolvedValue(11)
    const { req, res } = createMockReqRes()
    const next = vi.fn()

    await registerRateLimiter(req, res, next)

    expect(next).toHaveBeenCalledWith(expect.any(AppError))
    const error = next.mock.calls[0][0] as AppError
    expect(error.code).toBe(429)
    expect(error.error).toBe('REGISTER_RATE_LIMIT')
  })

  it('should allow exactly 10 requests', async () => {
    mockRedisClient.incr.mockResolvedValue(10)
    const { req, res } = createMockReqRes()
    const next = vi.fn()

    await registerRateLimiter(req, res, next)

    expect(next).toHaveBeenCalledWith()
  })

  it('should use x-forwarded-for when req.ip is undefined', async () => {
    mockRedisClient.incr.mockResolvedValue(1)
    mockRedisClient.expire.mockResolvedValue(1)
    const req = { ip: undefined, headers: { 'x-forwarded-for': '10.0.0.1' } } as unknown as Request
    const res = {} as Response
    const next = vi.fn()

    await registerRateLimiter(req, res, next)

    expect(mockRedisClient.incr).toHaveBeenCalledWith('ratelimit:register:10.0.0.1')
  })
})
