import crypto from 'node:crypto'
import { prisma } from '../config/database.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, CdkTimeType } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'
import { writeAuditLog, AuditAction, AuditTargetType } from './adminAuditLogService.js'
import type { AuditOperator } from './adminAuditLogService.js'

// ============================================================
// Story 7.3: 查询、导出、作废
// ============================================================

const EXPORT_MAX_ROWS = 10000

interface ListCdkCodesParams {
  page: number
  pageSize: number
  status?: string
  batchId?: string
  code?: string
}

interface CdkCodeListItem {
  id: number
  code: string
  status: string
  type: string
  durationDays: number
  batchId: string
  activatedBy: number | null
  activatedAt: string | null
  expireAt: string | null
  createdAt: string
  activatedUsername: string | null
}

interface ListCdkCodesResult {
  items: CdkCodeListItem[]
  total: number
  page: number
  pageSize: number
}

interface RevokeBatchResult {
  batchId: string
  revokedCount: number
}

// 状态/类型 label（CSV 导出用）
const STATUS_LABEL: Record<string, string> = { unused: '未使用', used: '已使用', revoked: '已作废' }
const TYPE_LABEL: Record<string, string> = { day_1: '1天', day_30: '30天', day_90: '90天' }

function buildCdkListItem(item: {
  id: number
  code: string
  status: string
  type: string
  durationDays: number
  batchId: string
  activatedBy: number | null
  activatedAt: Date | null
  createdAt: Date
  user?: { username: string } | null
}): CdkCodeListItem {
  return {
    id: item.id,
    code: item.code,
    status: item.status,
    type: item.type,
    durationDays: item.durationDays,
    batchId: item.batchId,
    activatedBy: item.activatedBy,
    activatedAt: item.activatedAt?.toISOString() ?? null,
    expireAt: item.activatedAt
      ? new Date(item.activatedAt.getTime() + item.durationDays * 86400000).toISOString()
      : null,
    createdAt: item.createdAt.toISOString(),
    activatedUsername: item.user?.username ?? null,
  }
}

/** 分页查询卡密列表 */
export async function listCdkCodes(params: ListCdkCodesParams): Promise<ListCdkCodesResult> {
  const { page, pageSize, status, batchId, code } = params

  const where: Record<string, unknown> = {}
  if (status) where.status = status
  if (batchId) where.batchId = batchId
  if (code) where.code = { contains: code }

  const [items, total] = await Promise.all([
    prisma.cdkCode.findMany({
      where,
      include: { user: { select: { username: true } } },
      skip: (page - 1) * pageSize,
      take: pageSize,
      orderBy: { createdAt: 'desc' },
    }),
    prisma.cdkCode.count({ where }),
  ])

  return {
    items: items.map(buildCdkListItem),
    total,
    page,
    pageSize,
  }
}

/** 导出查询（不分页，返回全量匹配记录） */
export async function exportCdkCodes(params: Omit<ListCdkCodesParams, 'page' | 'pageSize'>): Promise<CdkCodeListItem[]> {
  const where: Record<string, unknown> = {}
  if (params.status) where.status = params.status
  if (params.batchId) where.batchId = params.batchId
  if (params.code) where.code = { contains: params.code }

  const totalCount = await prisma.cdkCode.count({ where })
  if (totalCount > EXPORT_MAX_ROWS) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR,
      `导出数据量（${totalCount} 条）超过 ${EXPORT_MAX_ROWS} 条上限，请增加筛选条件缩小范围`)
  }

  const items = await prisma.cdkCode.findMany({
    where,
    include: { user: { select: { username: true } } },
    orderBy: { createdAt: 'desc' },
  })

  return items.map(buildCdkListItem)
}

/** 批次作废（仅作废 unused 卡密） */
export async function revokeBatch(batchId: string, operator: AuditOperator): Promise<RevokeBatchResult> {
  if (!batchId || typeof batchId !== 'string') {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '批次号不能为空')
  }

  const batchExists = await prisma.cdkCode.findFirst({ where: { batchId } })
  if (!batchExists) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '批次号不存在')
  }

  const result = await prisma.cdkCode.updateMany({
    where: { batchId, status: 'unused' },
    data: { status: 'revoked' },
  })

  logger.info(`CDK batch revoked: batchId=${batchId}, revokedCount=${result.count}`)

  await writeAuditLog({
    operatorId: operator.id,
    operatorName: operator.username,
    action: AuditAction.REVOKE_CDK_BATCH,
    targetType: AuditTargetType.CDK_BATCH,
    targetId: batchId,
    detail: { revokedCount: result.count },
  })

  return { batchId, revokedCount: result.count }
}

// === CSV 安全转义 ===

function escapeCsv(field: string | number | null | undefined): string {
  if (field === null || field === undefined) return ''
  let str = String(field)
  if (/^[=+\-@\t\r]/.test(str)) str = '\t' + str
  if (/[,"\n\r]/.test(str)) {
    str = `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function formatLocalTime(isoStr: string | null): string {
  if (!isoStr) return ''
  const date = new Date(isoStr)
  const tzOffset = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - tzOffset).toISOString().slice(0, 19).replace('T', ' ')
}

/** CSV 导出（含 BOM 头 + 字段转义） */
export function generateCsvExport(records: CdkCodeListItem[]): string {
  const headers = '卡密码,状态,时长类型,批次号,激活账号,激活时间,到期时间,创建时间'
  const rows = records.map(r => [
    escapeCsv(r.code),
    escapeCsv(STATUS_LABEL[r.status] || r.status),
    escapeCsv(TYPE_LABEL[r.type] || r.type),
    escapeCsv(r.batchId),
    escapeCsv(r.activatedUsername),
    escapeCsv(formatLocalTime(r.activatedAt)),
    escapeCsv(formatLocalTime(r.expireAt)),
    escapeCsv(formatLocalTime(r.createdAt)),
  ].join(','))
  return '\uFEFF' + [headers, ...rows].join('\n')
}

/** 文本导出（每行一个完整卡密码） */
export function generateTextExport(records: CdkCodeListItem[]): string {
  return records.map(r => r.code).join('\n')
}

// 自定义字母表 — 排除易混淆字符: 0/O/1/I/l
const CDK_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // 31 个字符
const CDK_CHAR_COUNT = 31
const CDK_BATCH_MAX_COUNT = 500

const CDK_DURATION_MAP: Record<CdkTimeType, number> = {
  [CdkTimeType.DAY_1]: 1,
  [CdkTimeType.DAY_30]: 30,
  [CdkTimeType.DAY_90]: 90,
}

interface GenerateBatchInput {
  count: number
  durationType: CdkTimeType
}

interface GenerateBatchResult {
  batchId: string
  count: number
  durationType: CdkTimeType
  codes: string[]
}

/**
 * 生成单个加密卡密
 * 格式: CDK-XXXX-XXXX-XXXX（12 有效字符 + 分隔符 + 前缀）
 * 前 11 位: crypto.randomInt 均匀随机（无模偏差）
 * 第 12 位: 校验位（前 11 位字符在字母表中索引之和 mod 31）
 */
export function generateCdkCode(): string {
  const chars: string[] = []
  let checksum = 0

  for (let i = 0; i < 11; i++) {
    const idx = crypto.randomInt(0, CDK_CHAR_COUNT)
    chars.push(CDK_ALPHABET[idx])
    checksum += idx
  }

  // 校验位
  chars.push(CDK_ALPHABET[checksum % CDK_CHAR_COUNT])

  // 格式化: CDK-XXXX-XXXX-XXXX
  return `CDK-${chars.slice(0, 4).join('')}-${chars.slice(4, 8).join('')}-${chars.slice(8, 12).join('')}`
}

/**
 * 验证卡密校验位
 */
export function validateCdkChecksum(code: string): boolean {
  // 提取有效字符（去掉 CDK- 前缀和分隔符）
  const raw = code.replace(/^CDK-/, '').replace(/-/g, '')
  if (raw.length !== 12) return false

  let checksum = 0
  for (let i = 0; i < 11; i++) {
    const idx = CDK_ALPHABET.indexOf(raw[i])
    if (idx === -1) return false
    checksum += idx
  }

  const expectedChar = CDK_ALPHABET[checksum % CDK_CHAR_COUNT]
  return raw[11] === expectedChar
}

/**
 * 批量生成卡密
 */
export async function generateCdkBatch(data: GenerateBatchInput, operator: AuditOperator): Promise<GenerateBatchResult> {
  const { count, durationType } = data

  // 1. 输入校验
  if (!count || count < 1 || count > CDK_BATCH_MAX_COUNT) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, `生成数量需在 1-${CDK_BATCH_MAX_COUNT} 之间`)
  }
  if (!Object.values(CdkTimeType).includes(durationType)) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '无效的时长类型')
  }

  const durationDays = CDK_DURATION_MAP[durationType]
  const batchId = crypto.randomUUID()

  // 2. 生成卡密（含唯一性校验）
  const codesSet = new Set<string>()
  while (codesSet.size < count) {
    codesSet.add(generateCdkCode())
  }
  const codes = Array.from(codesSet)

  // 3. 批量写入数据库
  await prisma.cdkCode.createMany({
    data: codes.map(code => ({
      code,
      type: durationType,
      durationDays,
      batchId,
      status: 'unused',
    })),
  })

  logger.info(`CDK batch generated: batchId=${batchId}, count=${count}, type=${durationType}`)

  await writeAuditLog({
    operatorId: operator.id,
    operatorName: operator.username,
    action: AuditAction.GENERATE_CDK,
    targetType: AuditTargetType.CDK_BATCH,
    targetId: batchId,
    detail: { count, durationType },
  })

  return { batchId, count, durationType, codes }
}
