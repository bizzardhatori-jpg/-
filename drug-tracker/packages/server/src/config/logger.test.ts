import { describe, it, expect } from 'vitest'
import { logger } from './logger.js'

describe('logger', () => {
  it('should be a winston logger instance', () => {
    expect(logger).toBeDefined()
    expect(typeof logger.info).toBe('function')
    expect(typeof logger.error).toBe('function')
    expect(typeof logger.warn).toBe('function')
    expect(typeof logger.debug).toBe('function')
  })

  it('should have transports configured', () => {
    expect(logger.transports.length).toBeGreaterThan(0)
  })

  it('should log without throwing', () => {
    expect(() => {
      logger.info('test message')
      logger.error('test error')
      logger.warn('test warning')
    }).not.toThrow()
  })
})
