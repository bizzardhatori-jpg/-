import { describe, it, expect } from 'vitest'

describe('env', () => {
  it('should export env object with required fields', async () => {
    // Set required env vars before importing
    process.env.DB_HOST = 'localhost'
    process.env.DB_PORT = '3306'
    process.env.DB_USER = 'root'
    process.env.DB_PASSWORD = 'test'
    process.env.DB_NAME = 'test_db'
    process.env.REDIS_HOST = 'localhost'
    process.env.REDIS_PORT = '6379'
    process.env.JWT_SECRET = 'test_secret'
    process.env.PORT = '4000'
    process.env.NODE_ENV = 'test'

    const { env } = await import('./env.js')

    expect(env.DB_HOST).toBe('localhost')
    expect(env.DB_PORT).toBe(3306)
    expect(env.DB_USER).toBe('root')
    expect(env.DB_PASSWORD).toBe('test')
    expect(env.DB_NAME).toBe('test_db')
    expect(env.REDIS_HOST).toBe('localhost')
    expect(env.REDIS_PORT).toBe(6379)
    expect(env.JWT_SECRET).toBe('test_secret')
    expect(env.PORT).toBe(4000)
    expect(env.NODE_ENV).toBe('test')
  })
})
