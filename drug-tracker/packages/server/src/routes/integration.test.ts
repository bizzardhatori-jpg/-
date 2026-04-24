import { describe, it, expect, afterAll, beforeAll } from 'vitest'
import { io as ioClient, type Socket as ClientSocket } from 'socket.io-client'
import http from 'node:http'

// Set env vars before importing app modules
process.env.DB_HOST = process.env.DB_HOST || 'localhost'
process.env.DB_PORT = process.env.DB_PORT || '3306'
process.env.DB_USER = process.env.DB_USER || 'root'
process.env.DB_PASSWORD = process.env.DB_PASSWORD || 'drug_tracker_dev_2026'
process.env.DB_NAME = process.env.DB_NAME || 'drug_tracker'
process.env.REDIS_HOST = process.env.REDIS_HOST || 'localhost'
process.env.REDIS_PORT = process.env.REDIS_PORT || '6379'
process.env.JWT_SECRET = process.env.JWT_SECRET || 'test_secret'
process.env.PORT = '0' // random port
process.env.NODE_ENV = 'test'

function httpGet(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => resolve({ status: res.statusCode || 0, body: data }))
    }).on('error', reject)
  })
}

describe('Integration: Server', () => {
  let baseUrl: string
  let clientSocket: ClientSocket
  let serverModule: typeof import('../app.js')

  beforeAll(async () => {
    serverModule = await import('../app.js')
    const { httpServer } = serverModule

    // Start on random port
    await new Promise<void>((resolve) => {
      httpServer.listen(0, () => resolve())
    })

    const address = httpServer.address()
    if (address && typeof address === 'object') {
      baseUrl = `http://localhost:${address.port}`
    }
  }, 15000)

  afterAll(async () => {
    if (clientSocket) clientSocket.disconnect()
    const { httpServer } = serverModule
    await new Promise<void>((resolve) => httpServer.close(() => resolve()))
  }, 10000)

  it('GET /api/health should return status ok', async () => {
    const { status, body } = await httpGet(`${baseUrl}/api/health`)
    const json = JSON.parse(body)

    expect(status).toBe(200)
    expect(json.code).toBe(200)
    expect(json.data.status).toBe('ok')
    expect(json.data.mysql).toBe('connected')
    expect(json.data.redis).toBe('connected')
    expect(typeof json.data.uptime).toBe('number')
  })

  it('Socket.io should reject unauthenticated WebSocket connections', async () => {
    clientSocket = ioClient(baseUrl, {
      transports: ['websocket'],
      reconnection: false,
    })

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Socket connection timeout')), 5000)
      clientSocket.on('connect', () => {
        clearTimeout(timeout)
        reject(new Error('Should not connect without auth'))
      })
      clientSocket.on('connect_error', (err) => {
        clearTimeout(timeout)
        expect(err.message).toBe('AUTH_FAILED')
        resolve()
      })
    })

    expect(clientSocket.connected).toBe(false)
  })

  it('GET /api/nonexistent should return 404', async () => {
    const { status } = await httpGet(`${baseUrl}/api/nonexistent`)
    expect(status).toBe(404)
  })
})
