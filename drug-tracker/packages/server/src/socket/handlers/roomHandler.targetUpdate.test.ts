import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS, ErrorCode, ROOM_TTL_SECONDS } from '@drug-tracker/shared'

const mockHgetall = vi.hoisted(() => vi.fn())
const mockWatch = vi.hoisted(() => vi.fn().mockResolvedValue('OK'))
const mockUnwatch = vi.hoisted(() => vi.fn().mockResolvedValue('OK'))
const mockMultiHset = vi.hoisted(() => vi.fn().mockReturnThis())
const mockMultiExpire = vi.hoisted(() => vi.fn().mockReturnThis())
const mockMultiExec = vi.hoisted(() => vi.fn())

vi.mock('../../config/redis.js', () => ({
  redisClient: {
    hgetall: (...args: unknown[]) => mockHgetall(...args),
    watch: (...args: unknown[]) => mockWatch(...args),
    unwatch: (...args: unknown[]) => mockUnwatch(...args),
    multi: () => ({
      hset: (...args: unknown[]) => mockMultiHset(...args),
      expire: (...args: unknown[]) => mockMultiExpire(...args),
      exec: () => mockMultiExec(),
    }),
    pipeline: () => ({
      expire: vi.fn().mockReturnThis(),
      exec: vi.fn().mockResolvedValue([]),
    }),
  },
}))

const mockEmitToRoom = vi.hoisted(() => vi.fn())

vi.mock('../../config/socketInstance.js', () => ({
  getIO: () => ({
    to: () => ({ emit: mockEmitToRoom }),
  }),
}))

vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('../../config/env.js', () => ({
  env: { JWT_SECRET: 'test-secret' },
}))

import { registerRoomHandler } from './roomHandler.js'
import { logger } from '../../config/logger.js'

function createMockSocket(userId = 1, username = 'hostUser') {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: 'socket-target-test',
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

describe('roomHandler — TARGET_UPDATE', () => {
  const roomId = 'room-test'
  const metaKey = `room:${roomId}:meta`
  const gridKey = `room:${roomId}:grid`
  const hostMember = { userId: 1, username: 'hostUser', isHost: true }
  const normalMember = { userId: 2, username: 'player2', isHost: false }

  beforeEach(() => {
    vi.clearAllMocks()
    mockWatch.mockResolvedValue('OK')
    mockUnwatch.mockResolvedValue('OK')
    mockMultiHset.mockReturnThis()
    mockMultiExpire.mockReturnThis()
    mockMultiExec.mockResolvedValue([['OK'], ['OK'], ['OK']])
  })

  it('should register TARGET_UPDATE listener', () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)
    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.TARGET_UPDATE, expect.any(Function))
  })

  // === 7.1 正常更新 ===
  it('should update targetNames and broadcast TARGET_UPDATED on valid update (no existing targetNames)', async () => {
    mockHgetall.mockResolvedValueOnce({
      members: JSON.stringify([hostMember, normalMember]),
      // 无 targetNames 字段 — 应初始化默认值
    })

    const socket = createMockSocket(1, 'hostUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 1,
      newName: '狮驼-飞机',
    })

    // 验证 WATCH
    expect(mockWatch).toHaveBeenCalledWith(metaKey)

    // 验证 HSET targetNames — 默认值中 index 1 被替换
    expect(mockMultiHset).toHaveBeenCalledWith(
      metaKey,
      'targetNames',
      JSON.stringify(['一速', '狮驼-飞机', '物理', '法系', '化生']),
    )

    // 验证 TTL 刷新
    expect(mockMultiExpire).toHaveBeenCalledWith(metaKey, ROOM_TTL_SECONDS)
    expect(mockMultiExpire).toHaveBeenCalledWith(gridKey, ROOM_TTL_SECONDS)

    // 验证广播 TARGET_UPDATED
    expect(mockEmitToRoom).toHaveBeenCalledWith(SOCKET_EVENTS.TARGET_UPDATED, {
      targetIndex: 1,
      newName: '狮驼-飞机',
    })
  })

  it('should update existing targetNames correctly', async () => {
    mockHgetall.mockResolvedValueOnce({
      members: JSON.stringify([hostMember]),
      targetNames: JSON.stringify(['一速', '二速', '物理', '法系', '化生']),
    })

    const socket = createMockSocket(1, 'hostUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 2,
      newName: '地府',
    })

    expect(mockMultiHset).toHaveBeenCalledWith(
      metaKey,
      'targetNames',
      JSON.stringify(['一速', '二速', '地府', '法系', '化生']),
    )
  })

  // === 7.2 非房主尝试更新 ===
  it('should emit ERROR_ROOM when non-host tries to update', async () => {
    mockHgetall.mockResolvedValueOnce({
      members: JSON.stringify([hostMember, normalMember]),
    })

    const socket = createMockSocket(2, 'player2') // 非房主
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '封系',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      code: ErrorCode.NOT_HOST,
      message: '非房主无权修改称呼',
    })
    expect(mockUnwatch).toHaveBeenCalled()
    expect(mockMultiHset).not.toHaveBeenCalled()
  })

  // === 7.3 房间不存在 ===
  it('should emit ERROR_ROOM when room does not exist', async () => {
    mockHgetall.mockResolvedValueOnce({})

    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '封系',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
    expect(mockUnwatch).toHaveBeenCalled()
  })

  // === 7.4 targetIndex 越界 ===
  it.each([
    { index: -1, desc: '负数' },
    { index: 5, desc: '超出上限' },
    { index: 1.5, desc: '非整数' },
  ])('should emit ERROR_ROOM when targetIndex is $desc ($index)', async ({ index }) => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: index,
      newName: '封系',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '参数非法' })
    expect(mockWatch).not.toHaveBeenCalled() // 参数校验在 WATCH 之前
  })

  // === 7.5 newName 非法 ===
  it('should emit ERROR_ROOM when newName is empty', async () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      message: '称呼长度需为 1-20 个字符',
    })
  })

  it('should emit ERROR_ROOM when newName is only whitespace', async () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '   ',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      message: '称呼长度需为 1-20 个字符',
    })
  })

  it('should emit ERROR_ROOM when newName exceeds 20 chars', async () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '一二三四五六七八九十一二三四五六七八九十一', // 21 chars
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      message: '称呼长度需为 1-20 个字符',
    })
  })

  // === 7.6 TTL 刷新 ===
  it('should refresh TTL for both metaKey and gridKey', async () => {
    mockHgetall.mockResolvedValueOnce({
      members: JSON.stringify([hostMember]),
    })

    const socket = createMockSocket(1, 'hostUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '封系',
    })

    expect(mockMultiExpire).toHaveBeenCalledTimes(2)
    expect(mockMultiExpire).toHaveBeenCalledWith(metaKey, ROOM_TTL_SECONDS)
    expect(mockMultiExpire).toHaveBeenCalledWith(gridKey, ROOM_TTL_SECONDS)
  })

  // === 7.7 Redis 异常 ===
  it('should handle Redis error gracefully', async () => {
    mockHgetall.mockRejectedValueOnce(new Error('Redis connection lost'))

    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '封系',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '修改称呼失败' })
    expect(logger.error).toHaveBeenCalled()
    expect(mockUnwatch).toHaveBeenCalled()
  })

  // === WATCH 冲突（乐观锁竞态） ===
  it('should emit ERROR_ROOM on WATCH conflict (exec returns null)', async () => {
    mockHgetall.mockResolvedValueOnce({
      members: JSON.stringify([hostMember]),
    })
    mockMultiExec.mockResolvedValueOnce(null)

    const socket = createMockSocket(1, 'hostUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '封系',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '操作冲突，请重试' })
    expect(mockEmitToRoom).not.toHaveBeenCalled() // 不广播 TARGET_UPDATED
    expect(logger.warn).toHaveBeenCalled()
  })

  it('should emit ERROR_ROOM when roomId is missing', async () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId: '',
      targetIndex: 0,
      newName: '封系',
    })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '参数非法' })
  })

  it('should trim whitespace from newName before saving', async () => {
    mockHgetall.mockResolvedValueOnce({
      members: JSON.stringify([hostMember]),
    })

    const socket = createMockSocket(1, 'hostUser')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.TARGET_UPDATE]({
      roomId,
      targetIndex: 0,
      newName: '  封系  ',
    })

    // 验证存储的是 trim 后的值
    const savedNames = JSON.parse(mockMultiHset.mock.calls[0][2])
    expect(savedNames[0]).toBe('封系')

    // 验证广播的也是 trim 后的值
    expect(mockEmitToRoom).toHaveBeenCalledWith(SOCKET_EVENTS.TARGET_UPDATED, {
      targetIndex: 0,
      newName: '封系',
    })
  })
})
