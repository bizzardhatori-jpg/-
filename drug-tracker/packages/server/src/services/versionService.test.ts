import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('../config/database.js', () => ({
  prisma: {
    systemStatus: {
      findMany: vi.fn(),
    },
  },
}))

vi.mock('../config/env.js', () => ({
  env: {
    MIN_VERSION: '0.0.1',
    LATEST_VERSION: '0.0.1',
    DOWNLOAD_URL: 'https://default.example.com/download',
  },
}))

import { prisma } from '../config/database.js'
import { getVersionInfo } from './versionService.js'

const mockFindMany = prisma.systemStatus.findMany as ReturnType<typeof vi.fn>

describe('getVersionInfo', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('SystemStatus 有值时返回数据库值', async () => {
    mockFindMany.mockResolvedValue([
      { key: 'min_version', value: '1.0.0' },
      { key: 'latest_version', value: '1.2.0' },
      { key: 'download_url', value: 'https://db.example.com/download' },
    ])

    const result = await getVersionInfo()

    expect(result).toEqual({
      minVersion: '1.0.0',
      latestVersion: '1.2.0',
      downloadUrl: 'https://db.example.com/download',
    })
  })

  it('SystemStatus 无记录时回退到 env 默认值', async () => {
    mockFindMany.mockResolvedValue([])

    const result = await getVersionInfo()

    expect(result).toEqual({
      minVersion: '0.0.1',
      latestVersion: '0.0.1',
      downloadUrl: 'https://default.example.com/download',
    })
  })

  it('部分 key 存在时混合返回', async () => {
    mockFindMany.mockResolvedValue([
      { key: 'min_version', value: '2.0.0' },
    ])

    const result = await getVersionInfo()

    expect(result).toEqual({
      minVersion: '2.0.0',
      latestVersion: '0.0.1',
      downloadUrl: 'https://default.example.com/download',
    })
  })
})
