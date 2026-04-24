import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const mockRedisClient = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  watch: vi.fn(),
  unwatch: vi.fn(),
  hgetall: vi.fn(),
  hset: vi.fn(),
  multi: vi.fn(),
  expire: vi.fn(),
  exists: vi.fn(),
  del: vi.fn(),
}))

const mockMulti = vi.hoisted(() => ({
  hset: vi.fn().mockReturnThis(),
  expire: vi.fn().mockReturnThis(),
  exec: vi.fn(),
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('../config/env.js', () => ({
  env: { JWT_SECRET: 'test-secret' },
}))

// Mock crypto.randomInt
vi.mock('node:crypto', () => ({
  randomInt: vi.fn((min: number, max: number) => min + Math.floor(Math.random() * (max - min))),
}))

import { joinRoom, createRoom, findUserActiveRoom, RoomExistsError } from './roomService.js'

describe('roomService - joinRoom', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mockRedisClient.multi.mockReturnValue(mockMulti)
    mockMulti.hset.mockReturnThis()
    mockMulti.expire.mockReturnThis()
  })

  const validMeta = {
    status: 'active',
    password: '1234',
    hostUsername: 'host',
    members: JSON.stringify([
      { userId: 100, username: 'host', isHost: true },
    ]),
  }

  it('should join room successfully', async () => {
    mockRedisClient.get.mockResolvedValue(null) // no activeRoom
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue(validMeta)
    mockMulti.exec.mockResolvedValue([['OK'], [1]])
    mockRedisClient.expire.mockResolvedValue(1)
    mockRedisClient.set.mockResolvedValue('OK')

    const result = await joinRoom(1, 'player1', '1234', '1234')

    expect(result.roomId).toBe('1234')
    expect(result.hostUsername).toBe('host')
    expect(result.members).toHaveLength(2)
    expect(result.members[1]).toEqual({ userId: 1, username: 'player1', isHost: false })
    // 验证 watch 被调用
    expect(mockRedisClient.watch).toHaveBeenCalledWith('room:1234:meta')
    // 验证 multi 事务
    expect(mockMulti.hset).toHaveBeenCalledWith('room:1234:meta', 'members', expect.any(String))
    expect(mockMulti.expire).toHaveBeenCalledWith('room:1234:meta', 7200)
    // 验证 grid TTL 盲刷新
    expect(mockRedisClient.expire).toHaveBeenCalledWith('room:1234:grid', 7200)
    // 验证 activeRoom 设置
    expect(mockRedisClient.set).toHaveBeenCalledWith('user:1:activeRoom', '1234', 'EX', 7200)
  })

  it('should throw 401 ROOM_PASSWORD_INVALID on wrong password', async () => {
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue(validMeta)
    mockRedisClient.unwatch.mockResolvedValue('OK')

    try {
      await joinRoom(1, 'player1', '1234', '9999')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(401)
      expect((err as AppError).error).toBe('ROOM_PASSWORD_INVALID')
    }
  })

  it('should throw 404 ROOM_NOT_FOUND when room does not exist', async () => {
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue({})
    mockRedisClient.unwatch.mockResolvedValue('OK')

    try {
      await joinRoom(1, 'player1', '9999', '1234')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(404)
      expect((err as AppError).error).toBe('ROOM_NOT_FOUND')
    }
  })

  it('should throw 404 when room status is not active', async () => {
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue({ ...validMeta, status: 'dissolved' })
    mockRedisClient.unwatch.mockResolvedValue('OK')

    try {
      await joinRoom(1, 'player1', '1234', '1234')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(404)
      expect((err as AppError).error).toBe('ROOM_NOT_FOUND')
    }
  })

  it('should throw 403 ROOM_FULL when room has 8 members', async () => {
    const fullMembers = Array.from({ length: 8 }, (_, i) => ({
      userId: i + 10,
      username: `user${i}`,
      isHost: i === 0,
    }))
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue({
      ...validMeta,
      members: JSON.stringify(fullMembers),
    })
    mockRedisClient.unwatch.mockResolvedValue('OK')

    try {
      await joinRoom(1, 'player1', '1234', '1234')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(403)
      expect((err as AppError).error).toBe('ROOM_FULL')
    }
  })

  it('should return idempotently when user already in room', async () => {
    const membersWithUser = [
      { userId: 100, username: 'host', isHost: true },
      { userId: 1, username: 'player1', isHost: false },
    ]
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue({
      ...validMeta,
      members: JSON.stringify(membersWithUser),
    })
    mockRedisClient.unwatch.mockResolvedValue('OK')

    const result = await joinRoom(1, 'player1', '1234', '1234')

    expect(result.members).toHaveLength(2)
    // 不应执行 multi
    expect(mockMulti.exec).not.toHaveBeenCalled()
  })

  it('should throw 409 ROOM_EXISTS when user is in another room', async () => {
    mockRedisClient.get.mockResolvedValue('5678') // activeRoom = 5678

    try {
      await joinRoom(1, 'player1', '1234', '1234')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(409)
      expect((err as AppError).error).toBe('ROOM_EXISTS')
    }
  })

  it('should allow joining same room when activeRoom matches', async () => {
    mockRedisClient.get.mockResolvedValue('1234') // activeRoom = same room
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue(validMeta)
    mockMulti.exec.mockResolvedValue([['OK'], [1]])
    mockRedisClient.expire.mockResolvedValue(1)
    mockRedisClient.set.mockResolvedValue('OK')

    const result = await joinRoom(1, 'player1', '1234', '1234')

    expect(result.roomId).toBe('1234')
  })

  it('should retry on concurrent modification (WATCH failed)', async () => {
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue(validMeta)
    // First attempt: exec returns null (concurrent modification)
    // Second attempt: exec returns results
    mockMulti.exec
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce([['OK'], [1]])
    mockRedisClient.expire.mockResolvedValue(1)
    mockRedisClient.set.mockResolvedValue('OK')

    const result = await joinRoom(1, 'player1', '1234', '1234')

    expect(result.roomId).toBe('1234')
    // watch 被调用了 2 次
    expect(mockRedisClient.watch).toHaveBeenCalledTimes(2)
    expect(mockMulti.exec).toHaveBeenCalledTimes(2)
  })

  it('should throw 500 after max retries exhausted', async () => {
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.watch.mockResolvedValue('OK')
    mockRedisClient.hgetall.mockResolvedValue(validMeta)
    // All 3 attempts return null
    mockMulti.exec.mockResolvedValue(null)

    try {
      await joinRoom(1, 'player1', '1234', '1234')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(500)
      expect((err as AppError).error).toBe('INTERNAL_ERROR')
    }
    expect(mockRedisClient.watch).toHaveBeenCalledTimes(3)
  })
})

describe('roomService - createRoom', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should create room successfully for VIP user', async () => {
    mockRedisClient.get.mockResolvedValue(null) // no activeRoom
    mockRedisClient.exists.mockResolvedValue(0) // room ID unique
    mockRedisClient.hset.mockResolvedValue(6)
    mockRedisClient.expire.mockResolvedValue(1)
    mockRedisClient.set.mockResolvedValue('OK')

    const result = await createRoom(1, 'vipUser', '1234')

    expect(result.roomId).toBeDefined()
    expect(result.password).toBe('1234')
    // 验证 Redis Hash 写入
    expect(mockRedisClient.hset).toHaveBeenCalledWith(
      expect.stringMatching(/^room:\d+:meta$/),
      expect.objectContaining({
        hostId: '1',
        hostUsername: 'vipUser',
        password: '1234',
        status: 'active',
      })
    )
    // 验证 TTL 设置
    expect(mockRedisClient.expire).toHaveBeenCalledWith(
      expect.stringMatching(/^room:\d+:meta$/),
      7200
    )
    // 验证反向映射 key 写入
    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'user:1:activeRoom',
      expect.any(String),
      'EX',
      7200
    )
  })

  it('should throw RoomExistsError when user already has active room', async () => {
    mockRedisClient.get.mockResolvedValue('5678') // has activeRoom
    mockRedisClient.exists.mockResolvedValue(1) // room meta exists

    try {
      await createRoom(1, 'vipUser', '1234')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(RoomExistsError)
      expect((err as RoomExistsError).roomId).toBe('5678')
      expect((err as RoomExistsError).code).toBe(409)
    }
  })

  it('should throw 400 on invalid password format', async () => {
    try {
      await createRoom(1, 'vipUser', 'abc')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })

  it('should throw 400 on too short password', async () => {
    try {
      await createRoom(1, 'vipUser', '12')
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
    }
  })

  it('should clean orphan activeRoom key and allow creation', async () => {
    mockRedisClient.get.mockResolvedValue('9999') // has activeRoom
    mockRedisClient.exists.mockResolvedValueOnce(0) // meta expired (orphan)
    mockRedisClient.del.mockResolvedValue(1) // orphan cleanup
    mockRedisClient.exists.mockResolvedValue(0) // room ID unique
    mockRedisClient.hset.mockResolvedValue(6)
    mockRedisClient.expire.mockResolvedValue(1)
    mockRedisClient.set.mockResolvedValue('OK')

    const result = await createRoom(1, 'vipUser', '1234')

    expect(result.roomId).toBeDefined()
    // 验证孤儿 key 被清理
    expect(mockRedisClient.del).toHaveBeenCalledWith('user:1:activeRoom')
  })
})

describe('roomService - findUserActiveRoom', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should return roomId when activeRoom exists and meta is valid', async () => {
    mockRedisClient.get.mockResolvedValue('1234')
    mockRedisClient.exists.mockResolvedValue(1)

    const result = await findUserActiveRoom(1)
    expect(result).toBe('1234')
  })

  it('should return null when no activeRoom key', async () => {
    mockRedisClient.get.mockResolvedValue(null)

    const result = await findUserActiveRoom(1)
    expect(result).toBeNull()
  })

  it('should clean orphan key and return null when meta expired', async () => {
    mockRedisClient.get.mockResolvedValue('1234')
    mockRedisClient.exists.mockResolvedValue(0) // meta gone
    mockRedisClient.del.mockResolvedValue(1)

    const result = await findUserActiveRoom(1)

    expect(result).toBeNull()
    expect(mockRedisClient.del).toHaveBeenCalledWith('user:1:activeRoom')
  })
})
