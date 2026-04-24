import request from './index'

export interface AuditLogItem {
  id: number
  operatorId: number | null
  operatorName: string
  action: string
  targetType: string
  targetId: string
  detail: Record<string, unknown> | null
  createdAt: string
}

export interface ListAuditLogsParams {
  page: number
  pageSize: number
  action?: string
  operatorName?: string
  startDate?: string
  endDate?: string
}

export interface ListAuditLogsResponse {
  items: AuditLogItem[]
  total: number
  page: number
  pageSize: number
}

export function listAuditLogs(params: ListAuditLogsParams) {
  return request.get<{ code: number; data: ListAuditLogsResponse }>('/admin/audit-logs', { params })
}
