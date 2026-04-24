import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS, ROOM_TTL_SECONDS } from '@drug-tracker/shared'

// === Mocks ===

const mockEval = vi.hoisted(() => vi.fn())
const mockPipelineExpire = vi.hoisted(() => vi.fn().mockReturnThis())
const mockPipelineExec = vi.hoisted(() => vi.fn().mockResolvedValue([]))

vi.mock('../../config/redis.js', () => ({
  redisClient: {
    eval: mockEval,
    pipeline: () => ({
      expire: mockPipelineExpire,
      exec: mockPipelineExec,
    }),
  },
}))

const mockLogger = vi.hoisted(() => ({
  info: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  debug: vi.fn(),
}))

vi.mock('../../config/logger.js', () => ({
  logger: mockLogger,
}))

vi.mock('../../config/env.js', () => ({
  env: { JWT_SECRET: 'test-secret' },
}))

import { registerDrugHandler } from './drugHandler.js'

// === Helpers ===

const MOCK_SOCKET_ID = 'abc123-socket-id'
const ROOM_ID = 'room-123'

function createMockSocket(userId = 1, username = 'testUser') {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: MOCK_SOCKET_ID,
    data: { userId, username } as Record<string, unknown>,
    rooms: new Set([MOCK_SOCKET_ID, ROOM_ID]),
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler
    }),
    emit: vi.fn(),
    _handlers: handlers,
  }
}

function createMockIo() {
  const mockBroadcastEmit = vi.fn()
  return {
    to: vi.fn().mockReturnValue({ emit: mockBroadcastEmit }),
    _broadcastEmit: mockBroadcastEmit,
  }
}

function validPayload(overrides: Record<string, unknown> = {}) {
  return {
    roomId: ROOM_ID,
    targetIndex: 0,
    drugKey: 'dajin',
    delta: 1,
    ...overrides,
  }
}

// === Tests ===

describe('drugHandler — drug:increment', () => {
  let socket: ReturnType<typeof createMockSocket>
  let io: ReturnType<typeof createMockIo>

  beforeEach(() => {
    vi.clearAllMocks()
    socket = createMockSocket()
    io = createMockIo()
    registerDrugHandler(socket as never, io as never)
  })

  it('should register DRUG_INCREMENT listener', () => {
    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.DRUG_INCREMENT, expect.any(Function))
  })

  // === 4.1: 正常 +1 操作 ===

  it('should execute Lua eval and broadcast drug:updated on +1', async () => {
    mockEval.mockResolvedValue(1)

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload())

    // 验证 Lua eval 调用参数
    expect(mockEval).toHaveBeenCalledWith(
      expect.stringContaining('HINCRBY'),
      1,
      `room:${ROOM_ID}:grid`,
      '0:dajin',
      1,
    )

    // 验证 pipeline TTL 刷新
    expect(mockPipelineExpire).toHaveBeenCalledWith(`room:${ROOM_ID}:grid`, ROOM_TTL_SECONDS)
    expect(mockPipelineExpire).toHaveBeenCalledWith(`room:${ROOM_ID}:meta`, ROOM_TTL_SECONDS)
    expect(mockPipelineExec).toHaveBeenCalled()

    // 验证广播 payload 结构
    expect(io.to).toHaveBeenCalledWith(ROOM_ID)
    expect(io._broadcastEmit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DRUG_UPDATED,
      expect.objectContaining({
        targetIndex: 0,
        drugKey: 'dajin',
        newValue: 1,
        operatorUsername: 'testUser',
        timestamp: expect.any(Number),
      }),
    )
  })

  // === 4.2: 正常 -1 操作 ===

  it('should pass delta -1 to Lua eval and broadcast correct newValue', async () => {
    mockEval.mockResolvedValue(2)

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ delta: -1 }))

    expect(mockEval).toHaveBeenCalledWith(
      expect.stringContaining('HINCRBY'),
      1,
      `room:${ROOM_ID}:grid`,
      '0:dajin',
      -1,
    )
    expect(io._broadcastEmit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DRUG_UPDATED,
      expect.objectContaining({ newValue: 2 }),
    )
  })

  // === 4.3: 零值保护 ===

  it('should broadcast newValue=0 when Lua script returns 0 (floor protection)', async () => {
    mockEval.mockResolvedValue(0)

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ delta: -1 }))

    expect(io._broadcastEmit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DRUG_UPDATED,
      expect.objectContaining({ newValue: 0 }),
    )
  })

  // === 4.4: TTL 刷新 ===

  it('should refresh both grid and meta TTL via pipeline', async () => {
    mockEval.mockResolvedValue(5)

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload())

    expect(mockPipelineExpire).toHaveBeenCalledWith(`room:${ROOM_ID}:grid`, 7200)
    expect(mockPipelineExpire).toHaveBeenCalledWith(`room:${ROOM_ID}:meta`, 7200)
    expect(mockPipelineExpire).toHaveBeenCalledTimes(2)
  })

  // === 4.5: 非法 delta ===

  it('should emit ERROR_DRUG and skip eval when delta is invalid (e.g. 5)', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ delta: 5 }))

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_DRUG, { message: '非法操作' })
    expect(mockEval).not.toHaveBeenCalled()
  })

  it('should emit ERROR_DRUG when delta is 0', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ delta: 0 }))

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_DRUG, { message: '非法操作' })
    expect(mockEval).not.toHaveBeenCalled()
  })

  // === 4.6: 不在房间 ===

  it('should emit ERROR_DRUG when socket is not in room', async () => {
    socket.rooms = new Set([MOCK_SOCKET_ID]) // 不在 room-123

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload())

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_DRUG, { message: '非法房间访问' })
    expect(mockEval).not.toHaveBeenCalled()
  })

  // === 4.7: roomId === socket.id 隐式房间绕过 ===

  it('should emit ERROR_DRUG when roomId equals socket.id (implicit room bypass)', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](
      validPayload({ roomId: MOCK_SOCKET_ID }),
    )

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_DRUG, { message: '非法房间访问' })
    expect(mockEval).not.toHaveBeenCalled()
  })

  // === 4.8: targetIndex 越界 ===

  it('should silently discard when targetIndex is -1', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ targetIndex: -1 }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
    expect(io._broadcastEmit).not.toHaveBeenCalled()
  })

  it('should silently discard when targetIndex is 5', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ targetIndex: 5 }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('should silently discard when targetIndex is non-integer (1.5)', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ targetIndex: 1.5 }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('should silently discard when targetIndex is a string', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ targetIndex: 'abc' }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  // === 4.9: drugKey 超长或非法 ===

  it('should silently discard when drugKey exceeds 50 characters', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](
      validPayload({ drugKey: 'a'.repeat(51) }),
    )

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('should silently discard when drugKey is empty string', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ drugKey: '' }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('should silently discard when drugKey is not a string', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ drugKey: 123 }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  // === roomId 净化 ===

  it('should silently discard when roomId exceeds 20 characters', async () => {
    socket.rooms.add('a'.repeat(21))

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](
      validPayload({ roomId: 'a'.repeat(21) }),
    )

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  it('should silently discard when roomId is not a string', async () => {
    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload({ roomId: 12345 }))

    expect(mockEval).not.toHaveBeenCalled()
    expect(socket.emit).not.toHaveBeenCalled()
  })

  // === 4.10: Redis 异常 ===

  it('should emit ERROR_DRUG and log error when Redis eval throws', async () => {
    const redisError = new Error('Redis connection lost')
    mockEval.mockRejectedValue(redisError)

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload())

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ERROR_DRUG, {
      message: '操作失败，请重试',
    })
    expect(mockLogger.error).toHaveBeenCalledWith(
      '[drugHandler] drug:increment error:',
      redisError,
    )
  })

  // === 4.11: Lua 脚本原子性验证 ===

  it('should pass complete Lua script with HINCRBY and zero-floor protection', async () => {
    mockEval.mockResolvedValue(3)

    await socket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload())

    const luaScript = mockEval.mock.calls[0][0] as string
    expect(luaScript).toContain('HINCRBY')
    expect(luaScript).toContain('HSET')
    expect(luaScript).toContain('current < 0')
    expect(luaScript).toContain('return 0')
    expect(luaScript).toContain('return current')
  })

  // === operatorUsername 来源验证 ===

  it('should use socket.data.username as operatorUsername, not payload', async () => {
    mockEval.mockResolvedValue(1)
    const customSocket = createMockSocket(99, 'serverTruth')
    const customIo = createMockIo()
    registerDrugHandler(customSocket as never, customIo as never)

    await customSocket._handlers[SOCKET_EVENTS.DRUG_INCREMENT](validPayload())

    expect(customIo._broadcastEmit).toHaveBeenCalledWith(
      SOCKET_EVENTS.DRUG_UPDATED,
      expect.objectContaining({ operatorUsername: 'serverTruth' }),
    )
  })
})
