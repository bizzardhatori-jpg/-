import { prisma } from '../config/database.js'
import { logger } from '../config/logger.js'

// ========== 常量 ==========

export const AuditAction = {
  BAN_VIP: 'BAN_VIP',
  DISSOLVE_ROOM: 'DISSOLVE_ROOM',
  GENERATE_CDK: 'GENERATE_CDK',
  REVOKE_CDK_BATCH: 'REVOKE_CDK_BATCH',
} as const

export type AuditActionType = (typeof AuditAction)[keyof typeof AuditAction]

export const AuditTargetType = {
  USER: 'User',
  ROOM: 'Room',
  CDK_BATCH: 'CdkBatch',
} as const

export type AuditTargetTypeValue = (typeof AuditTargetType)[keyof typeof AuditTargetType]

// ========== 公共类型 ==========

export interface AuditOperator {
  id: number
  username: string
}

// ========== 写入审计日志 ==========

interface WriteAuditLogParams {
  operatorId: number
  operatorName: string
  action: AuditActionType
  targetType: AuditTargetTypeValue
  targetId: string
  detail?: Record<string, unknown>
}

export async function writeAuditLog(params: WriteAuditLogParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        operatorId: params.operatorId,
        operatorName: params.operatorName,
        action: params.action,
        targetType: params.targetType,
        targetId: params.targetId,
        detail: params.detail ? JSON.stringify(params.detail) : null,
      },
    })
  } catch (err) {
    logger.error('Failed to write audit log', {
      params,
      error: err instanceof Error ? err.message : String(err),
    })
  }
}

// ========== 查询审计日志 ==========

interface ListAuditLogsParams {
  page: number
  pageSize: number
  action?: string
  operatorName?: string
  startDate?: string
  endDate?: string
}

interface AuditLogItem {
  id: number
  operatorId: number | null
  operatorName: string
  action: string
  targetType: string
  targetId: string
  detail: Record<string, unknown> | null
  createdAt: string
}

interface ListAuditLogsResult {
  items: AuditLogItem[]
  total: number
  page: number
  pageSize: number
}

export async function listAuditLogs(params: ListAuditLogsParams): Promise<ListAuditLogsResult> {
  const { page, pageSize, action, operatorName, startDate, endDate } = params

  const where: Record<string, unknown> = {}

  if (action) {
    where.action = action
  }
  if (operatorName) {
    where.operatorName = { contains: operatorName }
  }
  if (startDate || endDate) {
    where.createdAt = {
      ...(startDate ? { gte: new Date(startDate) } : {}),
      ...(endDate ? { lte: new Date(endDate) } : {}),
    }
  }

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
    prisma.auditLog.count({ where }),
  ])

  return {
    items: items.map(item => {
      let parsedDetail: Record<string, unknown> | null = null
      if (item.detail) {
        try {
          parsedDetail = JSON.parse(item.detail) as Record<string, unknown>
        } catch {
          parsedDetail = null
        }
      }
      return {
        id: item.id,
        operatorId: item.operatorId,
        operatorName: item.operatorName,
        action: item.action,
        targetType: item.targetType,
        targetId: item.targetId,
        detail: parsedDetail,
        createdAt: item.createdAt.toISOString(),
      }
    }),
    total,
    page,
    pageSize,
  }
}
