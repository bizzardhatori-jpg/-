import dotenv from 'dotenv'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// 加载根目录 .env（packages/server/src/config → 根目录需上四级）
dotenv.config({ path: path.resolve(__dirname, '../../../../.env') })

const requiredVars = [
  'DB_HOST',
  'DB_PORT',
  'REDIS_HOST',
  'REDIS_PORT',
  'JWT_SECRET',
] as const

const missing = requiredVars.filter((key) => !process.env[key])
if (missing.length > 0) {
  throw new Error(`Missing required environment variables: ${missing.join(', ')}`)
}

export const env = {
  DB_HOST: process.env.DB_HOST!,
  DB_PORT: Number(process.env.DB_PORT!),
  DB_USER: process.env.DB_USER || 'root',
  DB_PASSWORD: process.env.DB_PASSWORD || '',
  DB_NAME: process.env.DB_NAME || 'drug_tracker',
  REDIS_HOST: process.env.REDIS_HOST!,
  REDIS_PORT: Number(process.env.REDIS_PORT!),
  JWT_SECRET: process.env.JWT_SECRET!,
  PORT: Number(process.env.PORT) || 3000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  DATABASE_URL: process.env.DATABASE_URL || '',
  // 版本校验配置（可选，不加入 requiredVars）
  MIN_VERSION: process.env.MIN_VERSION || '0.0.1',
  LATEST_VERSION: process.env.LATEST_VERSION || '0.0.1',
  DOWNLOAD_URL: process.env.DOWNLOAD_URL || '',
} as const
