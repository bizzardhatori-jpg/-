import { describe, it, expect, vi, beforeEach } from 'vitest'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

const { mockLogger } = vi.hoisted(() => ({
  mockLogger: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}))

vi.mock('../../config/logger.js', () => ({
  logger: mockLogger,
}))

vi.mock('../../config/redis.js', () => ({
  redisClient: {},
}))

vi.mock('../../config/env.js', () => ({
  env: { JWT_SECRET: 'test-secret' },
}))

import { registerSystemHandler } from './systemHandler.js'

function createMockSocket() {
  const handlers: Record<string, (...args: unknown[]) => void> = {}
  return {
    id: 'socket-test',
    data: { userId: 1, username: 'tester' },
    on: vi.fn((event: string, handler: (...args: unknown[]) => void) => {
      handlers[event] = handler
    }),
    emit: vi.fn(),
    _handlers: handlers,
  }
}

describe('systemHandler — PING_LATENCY / PONG_LATENCY', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should register PING_LATENCY listener', () => {
    const socket = createMockSocket()
    registerSystemHandler(socket as never)

    expect(socket.on).toHaveBeenCalledWith(SOCKET_EVENTS.PING_LATENCY, expect.any(Function))
  })

  it('should reply PONG_LATENCY with same timestamp', () => {
    const socket = createMockSocket()
    registerSystemHandler(socket as never)

    const timestamp = Date.now()
    socket._handlers[SOCKET_EVENTS.PING_LATENCY]({ timestamp })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.PONG_LATENCY, { timestamp })
  })

  it('should echo exact timestamp without modification', () => {
    const socket = createMockSocket()
    registerSystemHandler(socket as never)

    const timestamp = 1710000000000
    socket._handlers[SOCKET_EVENTS.PING_LATENCY]({ timestamp })

    expect(socket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.PONG_LATENCY, { timestamp: 1710000000000 })
  })
})
