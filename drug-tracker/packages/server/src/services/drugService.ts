import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

export async function getDictionary() {
  const drugs = await prisma.drugConfig.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
    select: { key: true, name: true, category: true, sortOrder: true },
  })
  return drugs
}

export async function createDrug(data: {
  key: string
  name: string
  category: string
  sortOrder: number
}) {
  const existing = await prisma.drugConfig.findUnique({
    where: { key: data.key },
  })
  if (existing) {
    throw new AppError(409, ErrorCode.DRUG_KEY_EXISTS, `药品标识 "${data.key}" 已存在`)
  }

  const drug = await prisma.drugConfig.create({ data })
  logger.info('Drug created', { key: data.key, name: data.name })
  return drug
}

export async function updateDrug(
  id: number,
  data: Partial<{
    name: string
    category: string
    sortOrder: number
    isActive: boolean
  }>,
) {
  const existing = await prisma.drugConfig.findUnique({ where: { id } })
  if (!existing) {
    throw new AppError(404, ErrorCode.DRUG_NOT_FOUND, `药品 ID ${id} 不存在`)
  }

  const drug = await prisma.drugConfig.update({
    where: { id },
    data,
  })
  logger.info('Drug updated', { id, changes: data })
  return drug
}

export async function listAllDrugs(page: number, pageSize: number) {
  const [items, total] = await Promise.all([
    prisma.drugConfig.findMany({
      orderBy: { sortOrder: 'asc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.drugConfig.count(),
  ])

  return { items, total, page, pageSize }
}
