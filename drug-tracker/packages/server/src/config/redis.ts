import Redis from 'ioredis'
import { logger } from './logger.js'

const redisHost = process.env.REDIS_HOST || 'localhost'
const redisPort = Number(process.env.REDIS_PORT) || 6379

export const redisClient = new Redis({
  host: redisHost,
  port: redisPort,
  maxRetriesPerRequest: 3,
  retryStrategy(times) {
    const delay = Math.min(times * 200, 2000)
    return delay
  },
})

redisClient.on('connect', () => {
  logger.info('Redis connected', { host: redisHost, port: redisPort })
})

redisClient.on('error', (err) => {
  logger.error('Redis connection error', { error: err.message })
})

redisClient.on('close', () => {
  logger.warn('Redis connection closed')
})

export function isRedisReady(): boolean {
  return redisClient.status === 'ready'
}
