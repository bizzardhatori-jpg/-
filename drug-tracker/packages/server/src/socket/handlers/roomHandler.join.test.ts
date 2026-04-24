import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'

const mockPipeline = vi.hoisted(() => ({
  expire: vi.fn().mockReturnThis(),
  exec: vi.fn().mockResolvedValue([[null, 1], [null, 1]]),
}))

const mockRedisClient = vi.hoisted(() => ({
  hgetall: vi.fn(),
  pipeline: vi.fn(() => mockPipeline),
}))

vi.mock('../../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('../../config/env.js', () => ({
  env: { JWT_SECRET: 'test-secret' },
}))

vi.mock('../../config/socketInstance.js', () => ({
  getIO: vi.fn(),
}))

import { registerRoomHandler } from './roomHandler.js'

function createMockSocket(userId = 1, username = 'player1') {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: 'socket-test',
    data: { userId, username } as Record<string, unknown>,
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler
    }),
    emit: vi.fn(),
    to: vi.fn().mockReturnThis(),
    join: vi.fn(),
    leave: vi.fn(),
    _handlers: handlers,
  }
}

describe('roomHandler — ROOM_JOIN', () => {
  const roomId = '1234'

  const hostMember = { userId: 100, username: 'host', isHost: true }
  const member1 = { userId: 1, username: 'player1', isHost: false }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should register ROOM_JOIN listener', () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_JOIN, expect.any(Function))
  })

  it('should join socket room when user is authorized member', async () => {
    const meta = {
      status: 'active',
      members: JSON.stringify([hostMember, member1]),
    }
    mockRedisClient.hgetall.mockResolvedValue(meta)

    const socket = createMockSocket(1, 'player1')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_JOIN]({ roomId })

    // 验证 socket.join
    expect(socket.join).toHaveBeenCalledWith(roomId)
    // 验证 TTL 刷新 pipeline
    expect(mockRedisClient.pipeline).toHaveBeenCalled()
    expect(mockPipeline.expire).toHaveBeenCalledWith(`room:${roomId}:meta`, ROOM_TTL_SECONDS)
    expect(mockPipeline.expire).toHaveBeenCalledWith(`room:${roomId}:grid`, ROOM_TTL_SECONDS)
    // 验证广播 MEMBER_JOINED（排除自己）
    expect(socket.to).toHaveBeenCalledWith(roomId)
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.MEMBER_JOINED, {
      userId: 1,
      username: 'player1',
      isHost: false,
    })
  })

  it('should reject unauthorized user (not in members list) — security red line', async () => {
    const meta = {
      status: 'active',
      members: JSON.stringify([hostMember]),
    }
    mockRedisClient.hgetall.mockResolvedValue(meta)

    const socket = createMockSocket(999, 'hacker')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_JOIN]({ roomId })

    // 验证拒绝
    expect(socket.join).not.toHaveBeenCalled()
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      message: '未授权：请先通过密码验证',
    })
  })

  it('should emit error when room does not exist', async () => {
    mockRedisClient.hgetall.mockResolvedValue({})

    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_JOIN]({ roomId })

    expect(socket.join).not.toHaveBeenCalled()
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      message: '房间不存在或已解散',
    })
  })

  it('should emit error when room status is not active', async () => {
    mockRedisClient.hgetall.mockResolvedValue({
      status: 'dissolved',
      members: JSON.stringify([hostMember]),
    })

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_JOIN]({ roomId })

    expect(socket.join).not.toHaveBeenCalled()
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      message: '房间不存在或已解散',
    })
  })

  it('should broadcast isHost=true for host joining socket room', async () => {
    const meta = {
      status: 'active',
      members: JSON.stringify([hostMember]),
    }
    mockRedisClient.hgetall.mockResolvedValue(meta)

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_JOIN]({ roomId })

    expect(socket.join).toHaveBeenCalledWith(roomId)
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.MEMBER_JOINED, {
      userId: 100,
      username: 'host',
      isHost: true,
    })
  })
})
