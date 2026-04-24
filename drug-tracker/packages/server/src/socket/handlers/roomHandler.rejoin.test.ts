import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'

const mockHgetall = vi.hoisted(() => vi.fn())
const mockPipelineExpire = vi.hoisted(() => vi.fn().mockReturnThis())
const mockPipelineExec = vi.hoisted(() => vi.fn().mockResolvedValue([]))

vi.mock('../../config/redis.js', () => ({
  redisClient: {
    hgetall: (...args: unknown[]) => mockHgetall(...args),
    pipeline: () => ({
      expire: (...args: unknown[]) => mockPipelineExpire(...args),
      exec: () => mockPipelineExec(),
    }),
    watch: vi.fn(),
    unwatch: vi.fn(),
    multi: vi.fn(),
  },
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
import { logger } from '../../config/logger.js'

function createMockSocket(userId = 1, username = 'testUser') {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: 'socket-rejoin-test',
    data: { userId, username } as Record<string, unknown>,
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler
    }),
    emit: vi.fn(),
    join: vi.fn(),
    to: vi.fn().mockReturnThis(),
    leave: vi.fn(),
    _handlers: handlers,
  }
}

describe('roomHandler — ROOM_REJOIN', () => {
  const roomId = 'room-abc'
  const metaKey = `room:${roomId}:meta`
  const gridKey = `room:${roomId}:grid`

  const member1 = { userId: 1, username: 'testUser', isHost: true }
  const member2 = { userId: 2, username: 'player2', isHost: false }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should register ROOM_REJOIN listener', () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)
    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_REJOIN, expect.any(Function))
  })

  it('should rejoin room and return grid snapshot on valid rejoin', async () => {
    const members = [member1, member2]
    mockHgetall
      .mockResolvedValueOnce({ members: JSON.stringify(members) })
      .mockResolvedValueOnce({ '0:dajin': '3', '1:jiuzhuan': '5' })

    const socket = createMockSocket(1, 'testUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_REJOIN]({ roomId })

    expect(socket.join).toHaveBeenCalledWith(roomId)
    expect(mockHgetall).toHaveBeenCalledWith(metaKey)
    expect(mockHgetall).toHaveBeenCalledWith(gridKey)
    expect(mockPipelineExpire).toHaveBeenCalledWith(gridKey, ROOM_TTL_SECONDS)
    expect(mockPipelineExpire).toHaveBeenCalledWith(metaKey, ROOM_TTL_SECONDS)
    expect(mockPipelineExec).toHaveBeenCalled()
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_REJOINED, {
      gridData: { '0:dajin': '3', '1:jiuzhuan': '5' },
    })
  })

  it('should emit ERROR_ROOM when room does not exist', async () => {
    mockHgetall.mockResolvedValueOnce({})

    const socket = createMockSocket(1, 'testUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_REJOIN]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '房间已不存在' })
    expect(socket.join).not.toHaveBeenCalled()
  })

  it('should emit ERROR_ROOM when user is not a member', async () => {
    const members = [member2]
    mockHgetall.mockResolvedValueOnce({ members: JSON.stringify(members) })

    const socket = createMockSocket(1, 'testUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_REJOIN]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '您不在该房间中' })
    expect(socket.join).not.toHaveBeenCalled()
  })

  it('should handle Redis error gracefully', async () => {
    mockHgetall.mockRejectedValueOnce(new Error('Redis connection lost'))

    const socket = createMockSocket(1, 'testUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_REJOIN]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '重新加入房间失败' })
    expect(logger.error).toHaveBeenCalled()
  })

  it('should return empty gridData for empty grid (new room)', async () => {
    const members = [member1]
    mockHgetall
      .mockResolvedValueOnce({ members: JSON.stringify(members) })
      .mockResolvedValueOnce({})

    const socket = createMockSocket(1, 'testUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_REJOIN]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_REJOINED, { gridData: {} })
  })

  it('should refresh TTL for both grid and meta keys', async () => {
    const members = [member1]
    mockHgetall
      .mockResolvedValueOnce({ members: JSON.stringify(members) })
      .mockResolvedValueOnce({ '0:dajin': '1' })

    const socket = createMockSocket(1, 'testUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_REJOIN]({ roomId })

    expect(mockPipelineExpire).toHaveBeenCalledTimes(2)
    expect(mockPipelineExpire).toHaveBeenCalledWith(gridKey, 7200)
    expect(mockPipelineExpire).toHaveBeenCalledWith(metaKey, 7200)
  })
})
