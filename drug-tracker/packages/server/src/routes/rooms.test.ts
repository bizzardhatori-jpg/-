import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { errorHandler } from '../middleware/errorHandler.js'

const { mockCreateRoom, mockJoinRoom, mockAuthMiddleware } = vi.hoisted(() => ({
  mockCreateRoom: vi.fn(),
  mockJoinRoom: vi.fn(),
  mockAuthMiddleware: vi.fn(),
}))

// Mock RoomExistsError separately to keep class behavior
const { MockRoomExistsError } = vi.hoisted(() => {
  class MockRoomExistsError extends Error {
    code = 409
    error = 'ROOM_EXISTS'
    roomId: string
    constructor(roomId: string) {
      super('您已有一个进行中的房间')
      this.roomId = roomId
    }
  }
  return { MockRoomExistsError }
})

vi.mock('../services/roomService.js', () => ({
  createRoom: (...args: unknown[]) => mockCreateRoom(...args),
  joinRoom: (...args: unknown[]) => mockJoinRoom(...args),
  RoomExistsError: MockRoomExistsError,
}))

vi.mock('../middleware/authMiddleware.js', () => ({
  authMiddleware: (...args: unknown[]) => mockAuthMiddleware(...args),
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const options: http.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname,
      method,
      headers: { 'Content-Type': 'application/json' },
    }

    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body: JSON.parse(data) })
      })
    })

    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

describe('routes/rooms', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    // 默认 authMiddleware 通过且设置 req.user
    mockAuthMiddleware.mockImplementation(
      (req: express.Request, _res: express.Response, next: express.NextFunction) => {
        req.user = { userId: 1, username: 'testUser', isVip: true } as express.Request['user']
        next()
      },
    )

    const { default: roomsRouter } = await import('./rooms.js')
    const app = express()
    app.use(express.json())
    app.use('/api/rooms', roomsRouter)
    app.use(errorHandler)

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address() as { port: number }
        baseUrl = `http://127.0.0.1:${addr.port}`
        resolve()
      })
    })
  })

  afterEach(() => {
    server?.close()
  })

  // === POST /api/rooms — 创建房间 ===

  it('should return 201 on successful room creation', async () => {
    mockCreateRoom.mockResolvedValue({ roomId: '1234', password: '5678' })

    const res = await httpRequest(`${baseUrl}/api/rooms`, 'POST', { password: '5678' })

    expect(res.status).toBe(201)
    expect(res.body).toEqual({ code: 201, data: { roomId: '1234', password: '5678' } })
    expect(mockCreateRoom).toHaveBeenCalledWith(1, 'testUser', '5678')
  })

  it('should return 403 for non-VIP user creating room', async () => {
    mockAuthMiddleware.mockImplementation(
      (req: express.Request, _res: express.Response, next: express.NextFunction) => {
        req.user = { userId: 1, username: 'freeUser', isVip: false } as express.Request['user']
        next()
      },
    )

    const res = await httpRequest(`${baseUrl}/api/rooms`, 'POST', { password: '5678' })

    expect(res.status).toBe(403)
    expect(res.body.error).toBe('VIP_REQUIRED')
    expect(mockCreateRoom).not.toHaveBeenCalled()
  })

  it('should return 400 when password is missing', async () => {
    const res = await httpRequest(`${baseUrl}/api/rooms`, 'POST', {})

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('VALIDATION_ERROR')
  })

  it('should return 409 with roomId when ROOM_EXISTS', async () => {
    mockCreateRoom.mockRejectedValue(new MockRoomExistsError('9999'))

    const res = await httpRequest(`${baseUrl}/api/rooms`, 'POST', { password: '5678' })

    expect(res.status).toBe(409)
    expect(res.body.error).toBe('ROOM_EXISTS')
    expect((res.body as { data?: { roomId?: string } }).data?.roomId).toBe('9999')
  })

  // === POST /api/rooms/join — 加入房间 ===

  it('should return 200 on successful room join', async () => {
    mockJoinRoom.mockResolvedValue({
      roomId: '1234',
      members: [{ userId: 100, username: 'host', isHost: true }],
    })

    const res = await httpRequest(`${baseUrl}/api/rooms/join`, 'POST', {
      roomId: '1234',
      password: '5678',
    })

    expect(res.status).toBe(200)
    expect(res.body.code).toBe(200)
  })

  it('should return 400 on invalid roomId format', async () => {
    const res = await httpRequest(`${baseUrl}/api/rooms/join`, 'POST', {
      roomId: 'abc',
      password: '5678',
    })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('VALIDATION_ERROR')
  })

  it('should return 400 on invalid password format', async () => {
    const res = await httpRequest(`${baseUrl}/api/rooms/join`, 'POST', {
      roomId: '1234',
      password: 'abc',
    })

    expect(res.status).toBe(400)
    expect(res.body.error).toBe('VALIDATION_ERROR')
  })
})
