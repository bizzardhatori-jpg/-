import { describe, it, expect, vi, beforeEach } from 'vitest'

const { mockRedisClient } = vi.hoisted(() => ({
  mockRedisClient: {
    set: vi.fn(),
    get: vi.fn(),
    del: vi.fn(),
  },
}))

vi.mock('../config/redis.js', () => ({
  redisClient: mockRedisClient,
}))

vi.mock('svg-captcha', () => ({
  create: vi.fn(() => ({
    data: '<svg>mock</svg>',
    text: 'AbCd',
  })),
}))

import { generateCaptcha, verifyCaptcha } from './captchaService.js'

describe('captchaService', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('generateCaptcha', () => {
    it('should return captchaId and svg', async () => {
      mockRedisClient.set.mockResolvedValue('OK')

      const result = await generateCaptcha()

      expect(result.captchaId).toBeTruthy()
      expect(typeof result.captchaId).toBe('string')
      expect(result.svg).toBe('<svg>mock</svg>')
    })

    it('should store lowercase answer in Redis with TTL', async () => {
      mockRedisClient.set.mockResolvedValue('OK')

      await generateCaptcha()

      expect(mockRedisClient.set).toHaveBeenCalledWith(
        expect.stringMatching(/^captcha:.+$/),
        'abcd',
        'EX',
        60,
      )
    })
  })

  describe('verifyCaptcha', () => {
    it('should return true and delete key for correct answer', async () => {
      mockRedisClient.get.mockResolvedValue('abcd')
      mockRedisClient.del.mockResolvedValue(1)

      const result = await verifyCaptcha('test-id', 'AbCd')

      expect(result).toBe(true)
      expect(mockRedisClient.del).toHaveBeenCalledWith('captcha:test-id')
    })

    it('should return false for incorrect answer', async () => {
      mockRedisClient.get.mockResolvedValue('abcd')

      const result = await verifyCaptcha('test-id', 'wrong')

      expect(result).toBe(false)
      expect(mockRedisClient.del).not.toHaveBeenCalled()
    })

    it('should return false for expired/invalid captchaId', async () => {
      mockRedisClient.get.mockResolvedValue(null)

      const result = await verifyCaptcha('expired-id', 'abcd')

      expect(result).toBe(false)
    })
  })
})
