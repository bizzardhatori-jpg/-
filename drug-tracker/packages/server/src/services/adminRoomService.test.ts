import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const mockPipelineDel = vi.fn().mockReturnThis()
const mockPipelineHgetall = vi.fn().mockReturnThis()
const mockPipelineExec = vi.fn().mockResolvedValue([])

const {
  mockRedisScan,
  mockRedisHgetall,
  mockRedisPipeline,
  mockGetIO,
} = vi.hoisted(() => ({
  mockRedisScan: vi.fn().mockResolvedValue(['0', []]),
  mockRedisHgetall: vi.fn().mockResolvedValue({}),
  mockRedisPipeline: vi.fn(),
  mockGetIO: vi.fn(),
}))

vi.mock('../config/redis.js', () => ({
  redisClient: {
    scan: (...args: unknown[]) => mockRedisScan(...args),
    hgetall: (...args: unknown[]) => mockRedisHgetall(...args),
    pipeline: () => {
      mockRedisPipeline()
      return {
        del: mockPipelineDel,
        hgetall: mockPipelineHgetall,
        exec: mockPipelineExec,
      }
    },
  },
}))

vi.mock('../config/socketInstance.js', () => ({
  getIO: (...args: unknown[]) => mockGetIO(...args),
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('./adminAuditLogService.js', () => ({
  writeAuditLog: vi.fn().mockResolvedValue(undefined),
  AuditAction: { BAN_VIP: 'BAN_VIP', DISSOLVE_ROOM: 'DISSOLVE_ROOM', GENERATE_CDK: 'GENERATE_CDK', REVOKE_CDK_BATCH: 'REVOKE_CDK_BATCH' },
  AuditTargetType: { USER: 'User', ROOM: 'Room', CDK_BATCH: 'CdkBatch' },
}))

import { listActiveRooms, forceDissolveRoom } from './adminRoomService.js'

describe('adminRoomService', () => {
  const testOperator = { id: 1, username: 'admin' }

  beforeEach(() => {
    vi.clearAllMocks()
    mockPipelineDel.mockReturnThis()
    mockPipelineHgetall.mockReturnThis()
    mockPipelineExec.mockResolvedValue([])
  })

  describe('listActiveRooms', () => {
    it('should return active rooms with pipeline batch HGETALL', async () => {
      const members = JSON.stringify([
        { userId: 1, username: 'host1', isHost: true },
        { userId: 2, username: 'player2', isHost: false },
      ])

      mockRedisScan.mockResolvedValueOnce(['0', ['room:1234:meta']])
      mockPipelineExec.mockResolvedValueOnce([
        [null, { members, status: 'active', createdAt: '2026-03-20T10:00:00Z' }],
      ])

      const result = await listActiveRooms()

      expect(result).toHaveLength(1)
      expect(result[0]).toEqual({
        roomId: '1234',
        hostUsername: 'host1',
        memberCount: 2,
        createdAt: '2026-03-20T10:00:00Z',
      })
    })

    it('should skip non-active status rooms', async () => {
      const members = JSON.stringify([{ userId: 1, username: 'host1', isHost: true }])

      mockRedisScan.mockResolvedValueOnce(['0', ['room:1234:meta']])
      mockPipelineExec.mockResolvedValueOnce([
        [null, { members, status: 'inactive' }],
      ])

      const result = await listActiveRooms()
      expect(result).toHaveLength(0)
    })

    it('should skip pipeline errors', async () => {
      mockRedisScan.mockResolvedValueOnce(['0', ['room:1234:meta']])
      mockPipelineExec.mockResolvedValueOnce([
        [new Error('Redis error'), null],
      ])

      const result = await listActiveRooms()
      expect(result).toHaveLength(0)
    })

    it('should return empty array when no rooms exist', async () => {
      mockRedisScan.mockResolvedValueOnce(['0', []])

      const result = await listActiveRooms()
      expect(result).toHaveLength(0)
    })

    it('should handle multi-page SCAN cursor', async () => {
      const members1 = JSON.stringify([{ userId: 1, username: 'host1', isHost: true }])
      const members2 = JSON.stringify([{ userId: 2, username: 'host2', isHost: true }])

      mockRedisScan
        .mockResolvedValueOnce(['5', ['room:1111:meta']])
        .mockResolvedValueOnce(['0', ['room:2222:meta']])

      mockPipelineExec
        .mockResolvedValueOnce([[null, { members: members1, status: 'active' }]])
        .mockResolvedValueOnce([[null, { members: members2, status: 'active' }]])

      const result = await listActiveRooms()
      expect(result).toHaveLength(2)
    })
  })

  describe('forceDissolveRoom', () => {
    const members = [
      { userId: 1, username: 'host1', isHost: true },
      { userId: 2, username: 'player2', isHost: false },
    ]

    it('should delete meta + grid + activeRoom keys and broadcast ROOM_DISSOLVED', async () => {
      mockRedisHgetall.mockResolvedValue({ members: JSON.stringify(members), status: 'active' })

      const mockEmit = vi.fn()
      const mockLeave = vi.fn()
      const mockFetchSockets = vi.fn().mockResolvedValue([{ leave: mockLeave }, { leave: mockLeave }])
      mockGetIO.mockReturnValue({
        to: vi.fn(() => ({ emit: mockEmit })),
        in: vi.fn(() => ({ fetchSockets: mockFetchSockets })),
      })

      const result = await forceDissolveRoom('1234', testOperator)

      expect(result).toEqual({ roomId: '1234', memberCount: 2 })
      expect(mockPipelineDel).toHaveBeenCalledWith('room:1234:meta')
      expect(mockPipelineDel).toHaveBeenCalledWith('room:1234:grid')
      expect(mockPipelineDel).toHaveBeenCalledWith('user:1:activeRoom')
      expect(mockPipelineDel).toHaveBeenCalledWith('user:2:activeRoom')
      expect(mockEmit).toHaveBeenCalledWith('room:dissolved', { message: '房间已被管理员解散' })
      expect(mockLeave).toHaveBeenCalledWith('1234')
    })

    it('should throw 400 when roomId is empty', async () => {
      try {
        await forceDissolveRoom('', testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('VALIDATION_ERROR')
      }
    })

    it('should throw 400 when room does not exist', async () => {
      mockRedisHgetall.mockResolvedValue({})

      try {
        await forceDissolveRoom('9999', testOperator)
        expect.fail('Should have thrown')
      } catch (err) {
        expect(err).toBeInstanceOf(AppError)
        expect((err as AppError).code).toBe(400)
        expect((err as AppError).error).toBe('ROOM_NOT_FOUND')
      }
    })
  })
})
