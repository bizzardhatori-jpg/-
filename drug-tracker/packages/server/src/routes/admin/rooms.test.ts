import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { AppError, errorHandler } from '../../middleware/errorHandler.js'

const { mockListActiveRooms, mockForceDissolveRoom, mockAdminAuthMiddleware } = vi.hoisted(() => ({
  mockListActiveRooms: vi.fn(),
  mockForceDissolveRoom: vi.fn(),
  mockAdminAuthMiddleware: vi.fn(),
}))

vi.mock('../../services/adminRoomService.js', () => ({
  listActiveRooms: (...args: unknown[]) => mockListActiveRooms(...args),
  forceDissolveRoom: (...args: unknown[]) => mockForceDissolveRoom(...args),
}))

vi.mock('../../middleware/adminAuthMiddleware.js', () => ({
  adminAuthMiddleware: (...args: unknown[]) => mockAdminAuthMiddleware(...args),
}))

vi.mock('../../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

function httpRequest(
  url: string,
  method: 'GET' | 'POST' | 'PUT',
  body?: Record<string, unknown>,
  headers?: Record<string, string>,
): Promise<{ status: number; body: Record<string, unknown> }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const options: http.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method,
      headers: { 'Content-Type': 'application/json', ...headers },
    }

    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        let parsed: Record<string, unknown> = {}
        try { parsed = JSON.parse(data) } catch { /* non-JSON */ }
        resolve({ status: res.statusCode || 0, body: parsed })
      })
    })
    req.on('error', reject)
    if (body) req.write(JSON.stringify(body))
    req.end()
  })
}

describe('admin rooms routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    mockAdminAuthMiddleware.mockImplementation((req: { admin?: unknown }, _res: unknown, next: () => void) => {
      req.admin = { adminId: 1, username: 'admin' }
      next()
    })

    const roomsModule = await import('./rooms.js')
    const app = express()
    app.use(express.json())
    app.use('/api/admin/rooms', roomsModule.default)
    app.use(errorHandler)

    await new Promise<void>((resolve) => {
      server = app.listen(0, () => {
        const addr = server.address()
        if (addr && typeof addr === 'object') {
          baseUrl = `http://localhost:${addr.port}`
        }
        resolve()
      })
    })
  })

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()))
  })

  describe('GET /api/admin/rooms', () => {
    it('should return 200 with room list', async () => {
      const mockRooms = [
        { roomId: '1234', hostUsername: 'host1', memberCount: 3, createdAt: null },
      ]
      mockListActiveRooms.mockResolvedValue(mockRooms)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/rooms`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: mockRooms })
    })

    it('should filter by roomId search param', async () => {
      const mockRooms = [
        { roomId: '1234', hostUsername: 'host1', memberCount: 2, createdAt: null },
        { roomId: '5678', hostUsername: 'host2', memberCount: 1, createdAt: null },
      ]
      mockListActiveRooms.mockResolvedValue(mockRooms)

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/rooms?roomId=1234`,
        'GET',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      const data = body.data as Array<{ roomId: string }>
      expect(data).toHaveLength(1)
      expect(data[0].roomId).toBe('1234')
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/rooms`,
        'GET',
      )

      expect(status).toBe(401)
    })
  })

  describe('POST /api/admin/rooms/:roomId/dissolve', () => {
    it('should return 200 on successful dissolve', async () => {
      mockForceDissolveRoom.mockResolvedValue({ roomId: '1234', memberCount: 3 })

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/rooms/1234/dissolve`,
        'POST',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(200)
      expect(body).toEqual({ code: 200, data: { roomId: '1234', memberCount: 3 } })
      expect(mockForceDissolveRoom).toHaveBeenCalledWith('1234', { id: 1, username: 'admin' })
    })

    it('should return 400 when room not found', async () => {
      mockForceDissolveRoom.mockRejectedValue(
        new AppError(400, 'ROOM_NOT_FOUND', '房间不存在')
      )

      const { status, body } = await httpRequest(
        `${baseUrl}/api/admin/rooms/9999/dissolve`,
        'POST',
        undefined,
        { Authorization: 'Bearer admin-token' },
      )

      expect(status).toBe(400)
      expect(body.error).toBe('ROOM_NOT_FOUND')
    })

    it('should return 401 when no admin token', async () => {
      mockAdminAuthMiddleware.mockImplementation((_req: unknown, _res: unknown, next: (err: Error) => void) => {
        next(new AppError(401, 'NOT_ADMIN', '请先登录管理后台'))
      })

      const { status } = await httpRequest(
        `${baseUrl}/api/admin/rooms/1234/dissolve`,
        'POST',
      )

      expect(status).toBe(401)
    })
  })
})
