import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockJwt, mockRedisClient, mockUpdateSessionSocketId, mockLogger, mockTodayStrCST } = vi.hoisted(() => ({
  mockJwt: {
    verify: vi.fn(),
  },
  mockRedisClient: {
    get: vi.fn(),
    pfadd: vi.fn().mockResolvedValue(1),
    expire: vi.fn().mockResolvedValue(1),
  },
  mockUpdateSessionSocketId: vi.fn(),
  mockLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
  mockTodayStrCST: vi.fn(() => '2026-03-23'),
}))

vi.mock('jsonwebtoken', () => ({
  default: mockJwt,
}))

vi.mock('../../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../../config/env.js', () => ({
  env: {
    JWT_SECRET: 'test-secret',
  },
}))

vi.mock('../../services/authService.js', () => ({
  updateSessionSocketId: mockUpdateSessionSocketId,
}))

vi.mock('../../config/logger.js', () => ({
  logger: mockLogger,
}))

vi.mock('../../utils/dateUtils.js', () => ({
  todayStrCST: () => mockTodayStrCST(),
}))

import { socketAuth } from './socketAuth.js'

function createMockSocket(token?: string) {
  return {
    id: 'socket-123',
    handshake: {
      auth: token !== undefined ? { token } : {},
    },
    data: {} as Record<string, unknown>,
  } as never
}

describe('socketAuth middleware', () => {
  let mockNext: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    mockNext = vi.fn()
  })

  it('should authenticate with valid JWT + matching Redis session (AC-2)', async () => {
    const payload = { userId: 1, username: 'player001' }
    mockJwt.verify.mockReturnValue(payload)
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'valid-jwt', socketId: null })
    )
    mockUpdateSessionSocketId.mockResolvedValue(undefined)

    const socket = createMockSocket('valid-jwt')
    await socketAuth(socket, mockNext)

    // 验证 JWT 签名
    expect(mockJwt.verify).toHaveBeenCalledWith('valid-jwt', 'test-secret')

    // 验证 Redis session 比对
    expect(mockRedisClient.get).toHaveBeenCalledWith('user:1:session')

    // 验证 socketId 回填
    expect(mockUpdateSessionSocketId).toHaveBeenCalledWith(1, 'socket-123')

    // 验证 socket.data 绑定
    expect(socket.data.userId).toBe(1)
    expect(socket.data.username).toBe('player001')

    // 验证连接成功（next 无参数调用）
    expect(mockNext).toHaveBeenCalledWith()
  })

  it('should reject when no token provided (AC-3)', async () => {
    const socket = createMockSocket(undefined)
    await socketAuth(socket, mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(Error))
    const err = mockNext.mock.calls[0][0] as Error
    expect(err.message).toBe('AUTH_FAILED')
    expect(mockJwt.verify).not.toHaveBeenCalled()
  })

  it('should reject when JWT is invalid (AC-3)', async () => {
    mockJwt.verify.mockImplementation(() => {
      throw new Error('invalid signature')
    })

    const socket = createMockSocket('invalid-jwt')
    await socketAuth(socket, mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(Error))
    const err = mockNext.mock.calls[0][0] as Error
    expect(err.message).toBe('AUTH_FAILED')
  })

  it('should reject when JWT valid but Redis session token does not match (AC-3)', async () => {
    const payload = { userId: 1, username: 'player001' }
    mockJwt.verify.mockReturnValue(payload)
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'different-token', socketId: null })
    )

    const socket = createMockSocket('old-jwt')
    await socketAuth(socket, mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(Error))
    const err = mockNext.mock.calls[0][0] as Error
    expect(err.message).toBe('AUTH_FAILED')
    expect(mockUpdateSessionSocketId).not.toHaveBeenCalled()
  })

  it('should reject when no Redis session exists (AC-3)', async () => {
    const payload = { userId: 1, username: 'player001' }
    mockJwt.verify.mockReturnValue(payload)
    mockRedisClient.get.mockResolvedValue(null)

    const socket = createMockSocket('valid-jwt')
    await socketAuth(socket, mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(Error))
    const err = mockNext.mock.calls[0][0] as Error
    expect(err.message).toBe('AUTH_FAILED')
    expect(mockUpdateSessionSocketId).not.toHaveBeenCalled()
  })

  it('should reject when JWT is expired', async () => {
    mockJwt.verify.mockImplementation(() => {
      throw new Error('jwt expired')
    })

    const socket = createMockSocket('expired-jwt')
    await socketAuth(socket, mockNext)

    expect(mockNext).toHaveBeenCalledWith(expect.any(Error))
    const err = mockNext.mock.calls[0][0] as Error
    expect(err.message).toBe('AUTH_FAILED')
  })

  it('should PFADD userId to DAU HyperLogLog on successful auth', async () => {
    const payload = { userId: 42, username: 'player042' }
    mockJwt.verify.mockReturnValue(payload)
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'valid-jwt', socketId: null })
    )
    mockUpdateSessionSocketId.mockResolvedValue(undefined)

    const socket = createMockSocket('valid-jwt')
    await socketAuth(socket, mockNext)

    expect(mockRedisClient.pfadd).toHaveBeenCalledWith('dau:2026-03-23', '42')
    expect(mockRedisClient.expire).toHaveBeenCalledWith('dau:2026-03-23', 48 * 3600)
  })
})
