import { describe, it, expect } from 'vitest'
import { checkDatabaseConnection } from './database.js'

describe('database', () => {
  it('should export checkDatabaseConnection function', () => {
    expect(typeof checkDatabaseConnection).toBe('function')
  })
})
