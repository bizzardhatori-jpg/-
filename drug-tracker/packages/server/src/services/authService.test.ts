import { describe, it, expect, vi, beforeEach } from 'vitest'
import { AppError } from '../middleware/errorHandler.js'

const { mockVerifyCaptcha, mockPrismaUser, mockPrismaLoginLog, mockBcrypt, mockJwt, mockRedisClient, mockGetIO } = vi.hoisted(() => ({
  mockVerifyCaptcha: vi.fn(),
  mockPrismaUser: {
    findUnique: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
  },
  mockPrismaLoginLog: {
    create: vi.fn().mockResolvedValue({ id: 1 }),
  },
  mockBcrypt: {
    hash: vi.fn(async () => '$2b$10$hashedpasswordmock'),
    compare: vi.fn(),
  },
  mockJwt: {
    sign: vi.fn(() => 'mock-jwt-token'),
    verify: vi.fn(),
    decode: vi.fn(),
  },
  mockRedisClient: {
    get: vi.fn(),
    set: vi.fn(),
    zadd: vi.fn().mockResolvedValue(1),
    zremrangebyscore: vi.fn().mockResolvedValue(0),
    expire: vi.fn().mockResolvedValue(1),
    zcard: vi.fn().mockResolvedValue(1),
    zrange: vi.fn().mockResolvedValue([]),
    lpush: vi.fn().mockResolvedValue(1),
    ltrim: vi.fn().mockResolvedValue('OK'),
  },
  mockGetIO: vi.fn(),
}))

vi.mock('./captchaService.js', () => ({
  verifyCaptcha: (...args: unknown[]) => mockVerifyCaptcha(...args),
}))

vi.mock('../config/database.js', () => ({
  prisma: { user: mockPrismaUser, loginLog: mockPrismaLoginLog },
}))

vi.mock('bcryptjs', () => ({
  default: mockBcrypt,
}))

vi.mock('jsonwebtoken', () => ({
  default: mockJwt,
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('../config/env.js', () => ({
  env: {
    JWT_SECRET: 'test-secret',
    DB_HOST: 'localhost',
    DB_PORT: 3306,
    REDIS_HOST: 'localhost',
    REDIS_PORT: 6379,
    PORT: 3000,
    NODE_ENV: 'test',
  },
}))

vi.mock('../config/logger.js', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() },
}))

vi.mock('../config/socketInstance.js', () => ({
  getIO: (...args: unknown[]) => mockGetIO(...args),
}))

import { registerUser, loginUser, updateSessionSocketId } from './authService.js'

describe('authService - registerUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const validInput = {
    username: 'testuser',
    password: 'pass123',
    captchaId: 'cap-id-1',
    captchaAnswer: 'abcd',
  }

  it('should register successfully with valid input', async () => {
    mockVerifyCaptcha.mockResolvedValue(true)
    mockPrismaUser.findUnique.mockResolvedValue(null)
    mockPrismaUser.create.mockResolvedValue({ id: 1, username: 'testuser' })

    const result = await registerUser(validInput)

    expect(result).toEqual({ userId: 1, username: 'testuser' })
    expect(mockVerifyCaptcha).toHaveBeenCalledWith('cap-id-1', 'abcd')
    expect(mockPrismaUser.findUnique).toHaveBeenCalledWith({ where: { username: 'testuser' } })
    expect(mockPrismaUser.create).toHaveBeenCalled()
  })

  it('should reject invalid captcha', async () => {
    mockVerifyCaptcha.mockResolvedValue(false)

    await expect(registerUser(validInput)).rejects.toThrow(AppError)
    try {
      await registerUser(validInput)
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('CAPTCHA_INVALID')
    }
  })

  it('should reject duplicate username', async () => {
    mockVerifyCaptcha.mockResolvedValue(true)
    mockPrismaUser.findUnique.mockResolvedValue({ id: 1, username: 'testuser' })

    try {
      await registerUser(validInput)
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(409)
      expect((err as AppError).error).toBe('USERNAME_EXISTS')
    }
  })

  it('should reject invalid username (too short)', async () => {
    try {
      await registerUser({ ...validInput, username: 'ab' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })

  it('should reject invalid username (special chars)', async () => {
    try {
      await registerUser({ ...validInput, username: 'user@name' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })

  it('should reject short password', async () => {
    try {
      await registerUser({ ...validInput, password: '12345' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })

  it('should reject long password', async () => {
    try {
      await registerUser({ ...validInput, password: 'a'.repeat(21) })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })

  it('should reject missing captchaId', async () => {
    try {
      await registerUser({ ...validInput, captchaId: '' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })

  it('should reject missing captchaAnswer', async () => {
    try {
      await registerUser({ ...validInput, captchaAnswer: '' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
    }
  })
})

describe('authService - loginUser', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const mockUser = {
    id: 1,
    username: 'player001',
    passwordHash: '$2b$10$realhashedpassword',
    isVip: true,
    vipExpireAt: new Date('2026-04-15T00:00:00.000Z'),
    createdAt: new Date(),
    updatedAt: new Date(),
  }

  it('should login successfully and return token + user info', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('signed-jwt-token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    const result = await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    expect(result.token).toBe('signed-jwt-token')
    expect(result.user).toEqual({
      id: 1,
      username: 'player001',
      isVip: true,
      vipExpireAt: '2026-04-15T00:00:00.000Z',
    })
    expect(mockJwt.sign).toHaveBeenCalledWith(
      { userId: 1, username: 'player001', isVip: true },
      'test-secret',
      { expiresIn: 86400 }
    )
  })

  it('should return 401 when username does not exist (no enumeration leak)', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(null)
    mockBcrypt.compare.mockResolvedValue(false)

    try {
      await loginUser({ username: 'nonexistent', password: 'pass123', ip: '127.0.0.1' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(401)
      expect((err as AppError).error).toBe('INVALID_CREDENTIALS')
      expect((err as AppError).message).toBe('账号或密码错误')
      // 验证仍执行了 bcrypt.compare（防时序攻击）
      expect(mockBcrypt.compare).toHaveBeenCalled()
    }
  })

  it('should return 401 when password is wrong', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(false)

    try {
      await loginUser({ username: 'player001', password: 'wrongpass', ip: '127.0.0.1' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(401)
      expect((err as AppError).error).toBe('INVALID_CREDENTIALS')
      expect((err as AppError).message).toBe('账号或密码错误')
    }
  })

  it('should return 400 when username is empty', async () => {
    try {
      await loginUser({ username: '', password: 'pass123', ip: '127.0.0.1' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
      expect((err as AppError).message).toBe('请输入账号和密码')
    }
  })

  it('should return 400 when password is empty', async () => {
    try {
      await loginUser({ username: 'player001', password: '', ip: '127.0.0.1' })
      expect.fail('Should have thrown')
    } catch (err) {
      expect(err).toBeInstanceOf(AppError)
      expect((err as AppError).code).toBe(400)
      expect((err as AppError).error).toBe('VALIDATION_ERROR')
      expect((err as AppError).message).toBe('请输入账号和密码')
    }
  })

  it('should write Redis session with correct key and TTL', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('new-token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'user:1:session',
      JSON.stringify({ token: 'new-token', socketId: null }),
      'EX',
      86400
    )
  })

  it('should overwrite existing session (read old session first)', async () => {
    const mockEmit = vi.fn()
    const mockDisconnectSockets = vi.fn()
    mockGetIO.mockReturnValue({
      to: vi.fn(() => ({ emit: mockEmit })),
      in: vi.fn(() => ({ disconnectSockets: mockDisconnectSockets })),
    })

    const oldSession = JSON.stringify({ token: 'old-token', socketId: 'socket-abc' })
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('new-token')
    mockRedisClient.get.mockResolvedValue(oldSession)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    const result = await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    // 验证先读旧 session
    expect(mockRedisClient.get).toHaveBeenCalledWith('user:1:session')
    // 验证覆写新 session
    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'user:1:session',
      JSON.stringify({ token: 'new-token', socketId: null }),
      'EX',
      86400
    )
    expect(result.token).toBe('new-token')
  })

  it('should handle vipExpireAt as null when user is not VIP', async () => {
    const nonVipUser = { ...mockUser, isVip: false, vipExpireAt: null }
    mockPrismaUser.findUnique.mockResolvedValue(nonVipUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(nonVipUser)

    const result = await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    expect(result.user.vipExpireAt).toBeNull()
    expect(result.user.isVip).toBe(false)
  })

  it('should emit force-logout and disconnect when old session has socketId', async () => {
    const mockEmit = vi.fn()
    const mockDisconnectSockets = vi.fn()
    const mockIO = {
      to: vi.fn(() => ({ emit: mockEmit })),
      in: vi.fn(() => ({ disconnectSockets: mockDisconnectSockets })),
    }
    mockGetIO.mockReturnValue(mockIO)

    const oldSession = JSON.stringify({ token: 'old-token', socketId: 'socket-old-123' })
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('new-token')
    mockRedisClient.get.mockResolvedValue(oldSession)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    expect(mockGetIO).toHaveBeenCalled()
    expect(mockIO.to).toHaveBeenCalledWith('socket-old-123')
    expect(mockEmit).toHaveBeenCalledWith('auth:force-logout', {
      message: '您的账号已在其他设备登录',
    })
    expect(mockIO.in).toHaveBeenCalledWith('socket-old-123')
    expect(mockDisconnectSockets).toHaveBeenCalledWith(true)
  })

  it('should not trigger socket operations when old session has no socketId', async () => {
    const oldSession = JSON.stringify({ token: 'old-token', socketId: null })
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('new-token')
    mockRedisClient.get.mockResolvedValue(oldSession)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    expect(mockGetIO).not.toHaveBeenCalled()
  })

  it('should update lastLoginAt after successful login', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    await loginUser({ username: 'player001', password: 'pass123', ip: '127.0.0.1' })

    expect(mockPrismaUser.update).toHaveBeenCalledWith({
      where: { id: 1 },
      data: { lastLoginAt: expect.any(Date) },
    })
  })

  it('should create LoginLog record on successful login', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    await loginUser({ username: 'player001', password: 'pass123', ip: '192.168.1.100' })

    expect(mockPrismaLoginLog.create).toHaveBeenCalledWith({
      data: { userId: 1, ip: '192.168.1.100' },
    })
  })

  it('should ZADD ip to user recent_ips on successful login', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)

    await loginUser({ username: 'player001', password: 'pass123', ip: '10.0.0.1' })

    expect(mockRedisClient.zadd).toHaveBeenCalledWith('user:1:recent_ips', expect.any(Number), '10.0.0.1')
    expect(mockRedisClient.zremrangebyscore).toHaveBeenCalledWith('user:1:recent_ips', 0, expect.any(Number))
    expect(mockRedisClient.expire).toHaveBeenCalledWith('user:1:recent_ips', 600)
  })

  it('should push risk alert when >= 3 distinct IPs in 10 min', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)
    mockRedisClient.zcard.mockResolvedValue(3)
    mockRedisClient.zrange.mockResolvedValue(['10.0.0.1', '10.0.0.2', '10.0.0.3'])

    await loginUser({ username: 'player001', password: 'pass123', ip: '10.0.0.3' })

    expect(mockRedisClient.lpush).toHaveBeenCalledWith(
      'dashboard:risk_alerts',
      expect.stringContaining('"userId":1')
    )
    expect(mockRedisClient.ltrim).toHaveBeenCalledWith('dashboard:risk_alerts', 0, 49)
  })

  it('should NOT push risk alert when < 3 distinct IPs', async () => {
    mockPrismaUser.findUnique.mockResolvedValue(mockUser)
    mockBcrypt.compare.mockResolvedValue(true)
    mockJwt.sign.mockReturnValue('token')
    mockRedisClient.get.mockResolvedValue(null)
    mockRedisClient.set.mockResolvedValue('OK')
    mockPrismaUser.update.mockResolvedValue(mockUser)
    mockRedisClient.zcard.mockResolvedValue(2)

    await loginUser({ username: 'player001', password: 'pass123', ip: '10.0.0.1' })

    expect(mockRedisClient.lpush).not.toHaveBeenCalled()
  })
})

describe('authService - updateSessionSocketId', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('should update socketId in existing session with KEEPTTL', async () => {
    const existingSession = JSON.stringify({ token: 'jwt-token-abc', socketId: null })
    mockRedisClient.get.mockResolvedValue(existingSession)
    mockRedisClient.set.mockResolvedValue('OK')

    await updateSessionSocketId(42, 'new-socket-id-xyz')

    expect(mockRedisClient.get).toHaveBeenCalledWith('user:42:session')
    expect(mockRedisClient.set).toHaveBeenCalledWith(
      'user:42:session',
      JSON.stringify({ token: 'jwt-token-abc', socketId: 'new-socket-id-xyz' }),
      'KEEPTTL'
    )
  })

  it('should do nothing when session does not exist (expired)', async () => {
    mockRedisClient.get.mockResolvedValue(null)

    await updateSessionSocketId(99, 'socket-id')

    expect(mockRedisClient.get).toHaveBeenCalledWith('user:99:session')
    expect(mockRedisClient.set).not.toHaveBeenCalled()
  })
})
