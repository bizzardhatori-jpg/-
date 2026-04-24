import { describe, it, expect, vi, beforeEach } from 'vitest'
import type { Request, Response, NextFunction } from 'express'
import { AppError } from './errorHandler.js'

const { mockJwt, mockRedisClient } = vi.hoisted(() => ({
  mockJwt: {
    sign: vi.fn(),
    verify: vi.fn(),
    decode: vi.fn(),
  },
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
  },
}))

vi.mock('jsonwebtoken', () => ({
  default: mockJwt,
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../config/env.js', () => ({
  env: {
    JWT_SECRET: 'test-secret',
    DB_HOST: 'localhost',
    DB_PORT: 3306,
    REDIS_HOST: 'localhost',
    REDIS_PORT: 6379,
    PORT: 3000,
    NODE_ENV: 'test',
  },
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

import { authMiddleware } from './authMiddleware.js'

function createMockReq(authHeader?: string): Request {
  return {
    headers: {
      authorization: authHeader,
    },
  } as unknown as Request
}

function createMockRes(): Response {
  return {} as Response
}

describe('authMiddleware', () => {
  let mockNext: NextFunction

  beforeEach(() => {
    vi.clearAllMocks()
    mockNext = vi.fn()
  })

  it('should pass with valid token matching Redis session', async () => {
    const decoded = { userId: 1, username: 'player001', isVip: true }
    mockJwt.verify.mockReturnValue(decoded)
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'valid-token', socketId: null })
    )

    const req = createMockReq('Bearer valid-token')
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith()
    expect(req.user).toEqual({
      userId: 1,
      username: 'player001',
      isVip: true,
    })
  })

  it('should reject when Authorization header is missing', async () => {
    const req = createMockReq(undefined)
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(AppError))
    const err = (mockNext as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError
    expect(err.code).toBe(401)
    expect(err.error).toBe('TOKEN_EXPIRED')
  })

  it('should reject when Authorization header does not start with Bearer', async () => {
    const req = createMockReq('Basic some-token')
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(AppError))
    const err = (mockNext as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError
    expect(err.code).toBe(401)
    expect(err.error).toBe('TOKEN_EXPIRED')
  })

  it('should reject when JWT signature is invalid', async () => {
    mockJwt.verify.mockImplementation(() => {
      throw new Error('invalid signature')
    })

    const req = createMockReq('Bearer invalid-token')
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(AppError))
    const err = (mockNext as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError
    expect(err.code).toBe(401)
    expect(err.error).toBe('TOKEN_EXPIRED')
  })

  it('should reject when JWT token is expired', async () => {
    mockJwt.verify.mockImplementation(() => {
      throw new Error('jwt expired')
    })

    const req = createMockReq('Bearer expired-token')
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(AppError))
    const err = (mockNext as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError
    expect(err.code).toBe(401)
    expect(err.error).toBe('TOKEN_EXPIRED')
  })

  it('should reject when token is valid but does not match Redis (overwritten)', async () => {
    const decoded = { userId: 1, username: 'player001', isVip: true }
    mockJwt.verify.mockReturnValue(decoded)
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'different-token', socketId: null })
    )

    const req = createMockReq('Bearer old-token')
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(AppError))
    const err = (mockNext as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError
    expect(err.code).toBe(401)
    expect(err.error).toBe('TOKEN_EXPIRED')
  })

  it('should reject when Redis has no session for user', async () => {
    const decoded = { userId: 1, username: 'player001', isVip: true }
    mockJwt.verify.mockReturnValue(decoded)
    mockRedisClient.get.mockResolvedValue(null)

    const req = createMockReq('Bearer valid-token')
    await authMiddleware(req, createMockRes(), mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(AppError))
    const err = (mockNext as ReturnType<typeof vi.fn>).mock.calls[0][0] as AppError
    expect(err.code).toBe(401)
    expect(err.error).toBe('TOKEN_EXPIRED')
  })
})
