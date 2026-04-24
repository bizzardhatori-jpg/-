import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS, ErrorCode } from '@drug-tracker/shared'

const mockHgetall = vi.hoisted(() => vi.fn())
const mockPipelineDel = vi.hoisted(() => vi.fn().mockReturnThis())
const mockPipelineExpire = vi.hoisted(() => vi.fn().mockReturnThis())
const mockPipelineExec = vi.hoisted(() => vi.fn().mockResolvedValue([]))

vi.mock('../../config/redis.js', () => ({
  redisClient: {
    hgetall: (...args: unknown[]) => mockHgetall(...args),
    pipeline: () => ({
      del: (...args: unknown[]) => mockPipelineDel(...args),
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

const mockIoEmit = vi.hoisted(() => vi.fn())
const mockIoTo = vi.hoisted(() => vi.fn(() => ({ emit: mockIoEmit })))

vi.mock('../../config/socketInstance.js', () => ({
  getIO: () => ({
    to: (...args: unknown[]) => mockIoTo(...args),
  }),
}))

import { registerRoomHandler } from './roomHandler.js'
import { logger } from '../../config/logger.js'

function createMockSocket(userId = 1, username = 'player1') {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: 'socket-reset-test',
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

describe('roomHandler — ROUND_RESET', () => {
  const roomId = 'room-abc'
  const metaKey = `room:${roomId}:meta`
  const gridKey = `room:${roomId}:grid`

  const hostMember = { userId: 100, username: 'host', isHost: true }
  const member1 = { userId: 1, username: 'player1', isHost: false }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should register ROUND_RESET listener', () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)
    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.ROUND_RESET, expect.any(Function))
  })

  it('should emit error when roomId is missing', async () => {
    const socket = createMockSocket()
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId: '' })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '参数缺失' })
  })

  it('should emit error when room does not exist', async () => {
    mockHgetall.mockResolvedValueOnce({})

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '房间不存在' })
  })

  it('should emit NOT_HOST error when non-host sends round:reset (AC-6)', async () => {
    const members = [hostMember, member1]
    mockHgetall.mockResolvedValueOnce({ members: JSON.stringify(members) })

    const socket = createMockSocket(1, 'player1') // non-host
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, {
      code: ErrorCode.NOT_HOST,
      message: '非房主无权操作',
    })
    expect(mockPipelineDel).not.toHaveBeenCalled()
  })

  it('should broadcast ROUND_SNAPSHOT with gridData and targetNames, then DEL grid, then broadcast DRUG_CLEARED (AC-3)', async () => {
    const members = [hostMember, member1]
    const gridSnapshot = { '0:dajin': '3', '1:jiuzhuan': '5' }
    const targetNames = ['狮驼', '二速', '物理', '法系', '化生']

    // First hgetall: meta, second hgetall: grid
    mockHgetall
      .mockResolvedValueOnce({
        members: JSON.stringify(members),
        targetNames: JSON.stringify(targetNames),
      })
      .mockResolvedValueOnce(gridSnapshot)

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId })

    // 1. 验证 io.to(roomId) 被调用
    expect(mockIoTo).toHaveBeenCalledWith(roomId)

    // 2. 验证广播顺序：先 ROUND_SNAPSHOT，再 DRUG_CLEARED
    const emitCalls = mockIoEmit.mock.calls
    expect(emitCalls.length).toBe(2)
    expect(emitCalls[0][0]).toBe(SOCKET_EVENTS.ROUND_SNAPSHOT)
    expect(emitCalls[0][1]).toEqual({
      gridData: gridSnapshot,
      targetNames,
    })
    expect(emitCalls[1][0]).toBe(SOCKET_EVENTS.DRUG_CLEARED)
    expect(emitCalls[1][1]).toEqual({})

    // 3. 验证 pipeline: DEL grid + EXPIRE meta
    expect(mockPipelineDel).toHaveBeenCalledWith(gridKey)
    expect(mockPipelineExpire).toHaveBeenCalledWith(metaKey, ROOM_TTL_SECONDS)
    expect(mockPipelineExec).toHaveBeenCalled()

    // 4. 验证日志
    expect(logger.info).toHaveBeenCalledWith('房主开启新局', expect.objectContaining({
      roomId,
      userId: 100,
      username: 'host',
      snapshotFieldCount: 2,
    }))
  })

  it('should use DEFAULT_TARGET_NAMES when meta has no targetNames', async () => {
    const members = [hostMember]
    mockHgetall
      .mockResolvedValueOnce({ members: JSON.stringify(members) }) // no targetNames
      .mockResolvedValueOnce({})

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId })

    const snapshotPayload = mockIoEmit.mock.calls[0][1]
    expect(snapshotPayload.targetNames).toEqual(['一速', '二速', '物理', '法系', '化生'])
  })

  it('should handle empty grid snapshot gracefully', async () => {
    const members = [hostMember]
    mockHgetall
      .mockResolvedValueOnce({ members: JSON.stringify(members) })
      .mockResolvedValueOnce({}) // empty grid

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId })

    const snapshotPayload = mockIoEmit.mock.calls[0][1]
    expect(snapshotPayload.gridData).toEqual({})

    // Still DEL and broadcast DRUG_CLEARED
    expect(mockPipelineDel).toHaveBeenCalledWith(gridKey)
    expect(mockIoEmit.mock.calls[1][0]).toBe(SOCKET_EVENTS.DRUG_CLEARED)
  })

  it('should handle Redis error gracefully', async () => {
    mockHgetall.mockRejectedValueOnce(new Error('Redis connection lost'))

    const socket = createMockSocket(100, 'host')
    registerRoomHandler(socket as never)

    await socket._handlers[SOCKET_EVENTS.ROUND_RESET]({ roomId })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_ROOM, { message: '开启新局失败，请重试' })
    expect(logger.error).toHaveBeenCalled()
  })
})
