import path from 'node:path'
import dotenv from 'dotenv'
import { defineConfig } from 'prisma/config'

// 加载根目录 .env（packages/server → 根目录需要上两级）
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

export default defineConfig({
  schema: path.join(__dirname, 'prisma/schema.prisma'),
  migrations: {
    path: path.join(__dirname, 'prisma/migrations'),
    seed: 'npx tsx prisma/seed.ts',
  },
  datasource: {
    url: process.env.DATABASE_URL,
  },
})
