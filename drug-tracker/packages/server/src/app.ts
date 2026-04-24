// 1. 环境变量加载（必须最先执行）
import './config/env.js'

// 2. 依赖导入
import express from 'express'
import { createServer } from 'node:http'
import { Server } from 'socket.io'
import cors from 'cors'

// 3. 配置导入
import { checkDatabaseConnection } from './config/database.js'
import { redisClient, isRedisReady } from './config/redis.js'
import { logger } from './config/logger.js'

// 4. 路由导入
import healthRouter from './routes/health.js'
import versionRouter from './routes/version.js'
import authRouter from './routes/auth.js'
import roomsRouter from './routes/rooms.js'
import drugsRouter from './routes/drugs.js'
import adminDrugsRouter from './routes/admin/drugs.js'
import adminAuthRouter from './routes/admin/auth.js'
import adminCdkCodesRouter from './routes/admin/cdkCodes.js'
import adminUsersRouter from './routes/admin/users.js'
import adminRoomsRouter from './routes/admin/rooms.js'
import adminDashboardRouter from './routes/admin/dashboard.js'
import adminAuditLogsRouter from './routes/admin/auditLogs.js'
import usersRouter from './routes/users.js'

// 5. 中间件导入
import { errorHandler } from './middleware/errorHandler.js'

// 6. Socket.io 初始化导入
import { initSocket } from './socket/index.js'
import { setIO } from './config/socketInstance.js'

const app = express()
const httpServer = createServer(app)
const io = new Server(httpServer, {
  cors: { origin: '*' },
})

// trust proxy（致命：必须在路由之前设置，否则 req.ip 拿到的是 Docker 内网 IP）
app.set('trust proxy', 1)

// 中间件
app.use(cors())
app.use(express.json())

// 路由
app.use('/api', healthRouter)
app.use('/api/version', versionRouter)
app.use('/api/auth', authRouter)
app.use('/api/rooms', roomsRouter)
app.use('/api/drugs', drugsRouter)
app.use('/api/admin/drugs', adminDrugsRouter)
app.use('/api/admin/auth', adminAuthRouter)
app.use('/api/admin/cdk-codes', adminCdkCodesRouter)
app.use('/api/admin/users', adminUsersRouter)
app.use('/api/admin/rooms', adminRoomsRouter)
app.use('/api/admin/dashboard', adminDashboardRouter)
app.use('/api/admin/audit-logs', adminAuditLogsRouter)
app.use('/api/users', usersRouter)

// Socket.io
setIO(io)
initSocket(io)

// 错误处理（最后注册）
app.use(errorHandler)

// 启动（仅在直接运行时执行，测试时不自动启动）
const isDirectRun = process.argv[1]?.includes('app')

if (isDirectRun) {
  const PORT = process.env.PORT || 3000

  async function bootstrap(): Promise<void> {
    // 验证 MySQL 连通性
    const dbOk = await checkDatabaseConnection()
    if (dbOk) {
      logger.info('MySQL connection verified')
    } else {
      logger.error('MySQL connection failed')
    }

    // 验证 Redis 连通性
    await new Promise<void>((resolve) => {
      if (isRedisReady()) {
        logger.info('Redis connection verified')
        resolve()
      } else {
        redisClient.once('ready', () => {
          logger.info('Redis connection verified')
          resolve()
        })
        // 超时后继续启动
        setTimeout(() => {
          if (!isRedisReady()) {
            logger.warn('Redis not ready after timeout, continuing startup')
          }
          resolve()
        }, 5000)
      }
    })

    httpServer.listen(PORT, () => {
      logger.info(`Server running on port ${PORT}`)
    })
  }

  bootstrap().catch((err) => {
    logger.error('Failed to start server', { error: err })
    process.exit(1)
  })
}

export { app, httpServer, io }
