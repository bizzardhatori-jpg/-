import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockLogger, mockRedisClient, mockSocketAuth } = vi.hoisted(() => ({
  mockLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
  },
  mockSocketAuth: vi.fn(),
}))

vi.mock('../config/logger.js', () => ({
  logger: mockLogger,
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('./middleware/socketAuth.js', () => ({
  socketAuth: mockSocketAuth,
}))

import { initSocket } from './index.js'

function createMockIO() {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    use: vi.fn(),
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler
    }),
    _handlers: handlers,
  }
}

function createMockSocket(userId?: number, username?: string) {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: 'socket-abc',
    data: { userId, username } as Record<string, unknown>,
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler
    }),
    _handlers: handlers,
  }
}

describe('initSocket', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should register socketAuth middleware', () => {
    const io = createMockIO()
    initSocket(io as never)

    expect(io.use).toHaveBeenCalledWith(mockSocketAuth)
  })

  it('should log authenticated user info on connection', () => {
    const io = createMockIO()
    initSocket(io as never)

    const socket = createMockSocket(1, 'player001')
    io._handlers['connection'](socket)

    expect(mockLogger.info).toHaveBeenCalledWith('Socket connected', {
      socketId: 'socket-abc',
      userId: 1,
      username: 'player001',
    })
  })

  it('should safely clear socketId on disconnect when session matches (补丁 1)', async () => {
    const io = createMockIO()
    initSocket(io as never)

    const socket = createMockSocket(1, 'player001')
    io._handlers['connection'](socket)

    // Redis session 中的 socketId 与断开的 socket 匹配
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'jwt-token', socketId: 'socket-abc' })
    )
    mockRedisClient.set.mockResolvedValue('OK')

    // 触发 disconnect
    await socket._handlers['disconnect']('client namespace disconnect')

    expect(mockRedisClient.get).toHaveBeenCalledWith('user:1:session')
    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'user:1:session',
      JSON.stringify({ token: 'jwt-token', socketId: null }),
      'KEEPTTL'
    )
  })

  it('should NOT clear socketId when session has different socketId (互踢竞态保护)', async () => {
    const io = createMockIO()
    initSocket(io as never)

    const socket = createMockSocket(1, 'player001')
    io._handlers['connection'](socket)

    // Redis session 中的 socketId 已被新设备覆写
    mockRedisClient.get.mockResolvedValue(
      JSON.stringify({ token: 'jwt-token', socketId: 'socket-new-device' })
    )

    await socket._handlers['disconnect']('client namespace disconnect')

    expect(mockRedisClient.get).toHaveBeenCalledWith('user:1:session')
    // 不应调用 set，因为 socketId 已不匹配
    expect(mockRedisClient.set).not.toHaveBeenCalled()
  })

  it('should handle missing Redis session gracefully on disconnect', async () => {
    const io = createMockIO()
    initSocket(io as never)

    const socket = createMockSocket(1, 'player001')
    io._handlers['connection'](socket)

    mockRedisClient.get.mockResolvedValue(null)

    await socket._handlers['disconnect']('client namespace disconnect')

    expect(mockRedisClient.set).not.toHaveBeenCalled()
  })

  it('should handle Redis errors on disconnect without throwing', async () => {
    const io = createMockIO()
    initSocket(io as never)

    const socket = createMockSocket(1, 'player001')
    io._handlers['connection'](socket)

    mockRedisClient.get.mockRejectedValue(new Error('Redis connection lost'))

    await socket._handlers['disconnect']('client namespace disconnect')

    expect(mockLogger.error).toHaveBeenCalledWith(
      'Failed to clear socketId on disconnect',
      { userId: 1, error: expect.any(Error) }
    )
  })

  it('should skip socketId cleanup when socket has no userId', async () => {
    const io = createMockIO()
    initSocket(io as never)

    const socket = createMockSocket(undefined, undefined)
    io._handlers['connection'](socket)

    await socket._handlers['disconnect']('transport close')

    expect(mockRedisClient.get).not.toHaveBeenCalled()
  })
})
