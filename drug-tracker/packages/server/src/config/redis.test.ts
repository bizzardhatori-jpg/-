import { describe, it, expect } from 'vitest'
import { isRedisReady } from './redis.js'

describe('redis', () => {
  it('should export isRedisReady function', () => {
    expect(typeof isRedisReady).toBe('function')
  })

  it('isRedisReady should return a boolean', () => {
    const result = isRedisReady()
    expect(typeof result).toBe('boolean')
  })
})
