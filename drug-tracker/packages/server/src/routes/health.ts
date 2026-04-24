import { Router } from 'express'
import { checkDatabaseConnection } from '../config/database.js'
import { isRedisReady } from '../config/redis.js'

const router = Router()

router.get('/health', async (_req, res, next) => {
  try {
    const mysqlConnected = await checkDatabaseConnection()
    const redisConnected = isRedisReady()

    const status = mysqlConnected && redisConnected ? 'ok' : 'degraded'

    res.json({
      code: 200,
      data: {
        status,
        mysql: mysqlConnected ? 'connected' : 'disconnected',
        redis: redisConnected ? 'connected' : 'disconnected',
        uptime: process.uptime(),
      },
    })
  } catch (err) {
    next(err)
  }
})

export default router
