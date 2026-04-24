import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import express from 'express'
import http from 'node:http'
import { errorHandler } from '../middleware/errorHandler.js'

const { mockGetVersionInfo } = vi.hoisted(() => ({
  mockGetVersionInfo: vi.fn(),
}))

vi.mock('../services/versionService.js', () => ({
  getVersionInfo: (...args: unknown[]) => mockGetVersionInfo(...args),
}))

function httpRequest(
  url: string,
  method: 'GET',
): Promise<{ status: number; body: Record<string, unknown>; headers: http.IncomingHttpHeaders }> {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url)
    const options: http.RequestOptions = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname,
      method,
    }

    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        resolve({ status: res.statusCode || 0, body: JSON.parse(data), headers: res.headers })
      })
    })
    req.on('error', reject)
    req.end()
  })
}

describe('version routes', () => {
  let server: http.Server
  let baseUrl: string

  beforeEach(async () => {
    vi.clearAllMocks()

    const versionModule = await import('./version.js')
    const app = express()
    app.use(express.json())
    app.use('/api/version', versionModule.default)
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

  it('GET /api/version — 200 + 正确结构', async () => {
    mockGetVersionInfo.mockResolvedValue({
      minVersion: '1.0.0',
      latestVersion: '1.2.0',
      downloadUrl: 'https://example.com/download',
    })

    const { status, body, headers } = await httpRequest(`${baseUrl}/api/version`, 'GET')

    expect(status).toBe(200)
    expect(body).toEqual({
      code: 200,
      data: {
        minVersion: '1.0.0',
        latestVersion: '1.2.0',
        downloadUrl: 'https://example.com/download',
      },
    })
    expect(headers['cache-control']).toBe('no-cache, no-store, must-revalidate')
    expect(headers['pragma']).toBe('no-cache')
    expect(headers['expires']).toBe('0')
  })

  it('无需 Token 即可访问', async () => {
    mockGetVersionInfo.mockResolvedValue({
      minVersion: '1.0.0',
      latestVersion: '1.0.0',
      downloadUrl: '',
    })

    const { status } = await httpRequest(`${baseUrl}/api/version`, 'GET')

    expect(status).toBe(200)
  })
})
