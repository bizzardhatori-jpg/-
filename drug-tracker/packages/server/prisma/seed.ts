import { prisma } from '../src/config/database.js'
import bcrypt from 'bcryptjs'

const defaultDrugs = [
  { key: 'dajin', name: '大金', category: '恢复', sortOrder: 1 },
  { key: 'jiuzhuan', name: '九转', category: '恢复', sortOrder: 2 },
  { key: 'wulong', name: '五龙', category: '恢复', sortOrder: 3 },
  { key: 'shexie', name: '蛇蝎', category: '控制', sortOrder: 4 },
  { key: 'wuhun', name: '无魂', category: '控制', sortOrder: 5 },
  { key: 'lingbao', name: '灵宝', category: '法宝', sortOrder: 6 },
  { key: 'baoxindan', name: '保心丹', category: '恢复', sortOrder: 7 },
  { key: 'dingshen', name: '定神', category: '控制', sortOrder: 8 },
  { key: 'fawenxia', name: '发瘟匣', category: '法宝', sortOrder: 9 },
  { key: 'jinghunling', name: '惊魂铃', category: '法宝', sortOrder: 10 },
  { key: 'heiyu', name: '黑玉', category: '法宝', sortOrder: 11 },
]

async function main() {
  for (const drug of defaultDrugs) {
    await prisma.drugConfig.upsert({
      where: { key: drug.key },
      create: drug,
      update: {
        name: drug.name,
        category: drug.category,
        sortOrder: drug.sortOrder,
      },
    })
  }
  console.log(`Seeded ${defaultDrugs.length} default drugs`)

  // 预置默认管理员
  const passwordHash = await bcrypt.hash('admin123', 10)
  await prisma.admin.upsert({
    where: { username: 'admin' },
    create: { username: 'admin', passwordHash },
    update: {},
  })
  console.log('Seeded default admin: admin / admin123')
}

main()
  .catch((e) => {
    console.error('Seed failed:', e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
