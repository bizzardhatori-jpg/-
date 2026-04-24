import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'

const mockRedisClient = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  watch: vi.fn(),
  unwatch: vi.fn(),
  hgetall: vi.fn(),
  multi: vi.fn(),
  expire: vi.fn(),
  del: vi.fn(),
}))

const mockMulti = vi.hoisted(() => ({
  hset: vi.fn().mockReturnThis(),
  expire: vi.fn().mockReturnThis(),
  del: vi.fn().mockReturnThis(),
  exec: vi.fn(),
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
    leave: vi.fn(),
    _handlers: handlers,
  }
}

describe('roomHandler — ROOM_LEAVE', () => {
  const roomId = '1234'
  const metaKey = `room:${roomId}:meta`
  const gridKey = `room:${roomId}:grid`

  const hostMember = { userId: 100, username: 'host', isHost: true }
  const member1 = { userId: 1, username: 'player1', isHost: false }
  const member2 = { userId: 2, username: 'player2', isHost: false }

  beforeEach(() => {
    vi.clearAllMocks()
    mockRedisClient.multi.mockReturnValue(mockMulti)
    mockMulti.hset.mockReturnThis()
    mockMulti.expire.mockReturnThis()
    mockMulti.del.mockReturnThis()
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.unwatch.mockResolvedValue('OK')
  })

  it('should register ROOM_LEAVE listener', () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_LEAVE, expect.any(Function))
  })

  it('should emit error when roomId is missing', async () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId: '' })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '缺少 roomId' })
  })

  // === 成员退出测试 ===

  it('should remove member from room and broadcast MEMBER_LEFT', async () => {
    const members = [hostMember, member1, member2]
    mockRedisClient.hgetall.mockResolvedValue({
      members: JSON.stringify(members),
    })
    mockMulti.exec.mockResolvedValue([['OK'], [1], [1]])

    const socket = createMockSocket(1, 'player1')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId })

    // 验证 WATCH 被调用
    expect(mockRedisClient.watch).toHaveBeenCalledWith(metaKey)
    // 验证 multi 事务：hset 更新 members, expire 刷新 TTL, del 清理 activeRoom
    expect(mockMulti.hset).toHaveBeenCalledWith(metaKey, 'members', expect.any(String))
    expect(mockMulti.expire).toHaveBeenCalledWith(metaKey, ROOM_TTL_SECONDS)
    expect(mockMulti.del).toHaveBeenCalledWith('user:1:activeRoom')
    // 验证 hset 中的 members 不包含 userId=1
    const savedMembers = JSON.parse(mockMulti.hset.mock.calls[0][2])
    expect(savedMembers).toHaveLength(2)
    expect(savedMembers.find((m: { userId: number }) => m.userId === 1)).toBeUndefined()
    // 验证广播 MEMBER_LEFT
    expect(socket.to).toHaveBeenCalledWith(roomId)
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.MEMBER_LEFT, { userId: 1, username: 'player1' })
    // 验证 socket.leave
    expect(socket.leave).toHaveBeenCalledWith(roomId)
  })

  // === 房主退出测试 ===

  it('should destroy room when host leaves — delete meta, grid, all activeRoom keys', async () => {
    const members = [hostMember, member1, member2]
    mockRedisClient.hgetall.mockResolvedValue({
      members: JSON.stringify(members),
    })
    mockMulti.exec.mockResolvedValue([1, 1, 1, 1, 1])

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId })

    // 验证 WATCH
    expect(mockRedisClient.watch).toHaveBeenCalledWith(metaKey)
    // 验证 DEL meta + DEL grid
    expect(mockMulti.del).toHaveBeenCalledWith(metaKey)
    expect(mockMulti.del).toHaveBeenCalledWith(gridKey)
    // 验证清理所有成员的 activeRoom
    expect(mockMulti.del).toHaveBeenCalledWith('user:100:activeRoom')
    expect(mockMulti.del).toHaveBeenCalledWith('user:1:activeRoom')
    expect(mockMulti.del).toHaveBeenCalledWith('user:2:activeRoom')
    // 验证广播 ROOM_DISSOLVED
    expect(socket.to).toHaveBeenCalledWith(roomId)
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_DISSOLVED, { message: '房间已被房主解散' })
    // 验证 socket.leave
    expect(socket.leave).toHaveBeenCalledWith(roomId)
  })

  // === 边界情况测试 ===

  it('should handle room not found gracefully', async () => {
    mockRedisClient.hgetall.mockResolvedValue({})

    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId })

    expect(mockRedisClient.unwatch).toHaveBeenCalled()
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
  })

  it('should handle user not in room gracefully', async () => {
    mockRedisClient.hgetall.mockResolvedValue({
      members: JSON.stringify([hostMember, member2]),
    })

    const socket = createMockSocket(999, 'ghost')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId })

    expect(mockRedisClient.unwatch).toHaveBeenCalled()
    expect(mockMulti.exec).not.toHaveBeenCalled()
  })

  it('should retry on concurrent modification (WATCH conflict)', async () => {
    const members = [hostMember, member1]
    mockRedisClient.hgetall.mockResolvedValue({
      members: JSON.stringify(members),
    })
    // First attempt: exec returns null (conflict), second attempt: success
    mockMulti.exec
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([['OK'], [1], [1]])

    const socket = createMockSocket(1, 'player1')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId })

    // WATCH 被调用 2 次
    expect(mockRedisClient.watch).toHaveBeenCalledTimes(2)
    expect(mockMulti.exec).toHaveBeenCalledTimes(2)
    // 最终仍然成功
    expect(socket.leave).toHaveBeenCalledWith(roomId)
  })

  it('should emit error after max retries exhausted', async () => {
    const members = [hostMember, member1]
    mockRedisClient.hgetall.mockResolvedValue({
      members: JSON.stringify(members),
    })
    // All 3 attempts return null
    mockMulti.exec.mockResolvedValue(null)

    const socket = createMockSocket(1, 'player1')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROOM_LEAVE]({ roomId })

    expect(mockRedisClient.watch).toHaveBeenCalledTimes(3)
    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '服务器繁忙，请重试' })
  })
})
