import request from './index'
import type { CdkTimeType } from '@drug-tracker/shared'

interface GenerateCdkData {
  batchId: string
  count: number
  durationType: CdkTimeType
  codes: string[]
}

interface GenerateCdkResponse {
  code: 200
  data: GenerateCdkData
}

export function generateCdkBatch(count: number, durationType: CdkTimeType): Promise<GenerateCdkResponse> {
  return request.post('/admin/cdk-codes/generate', { count, durationType })
}

// ============================================================
// Story 7.3: 查询、导出、批次作废
// ============================================================

export interface CdkCodeItem {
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

export interface ListCdkParams {
  page: number
  pageSize: number
  status?: string
  batchId?: string
  code?: string
}

interface ListCdkResponse {
  code: 200
  data: {
    items: CdkCodeItem[]
    total: number
    page: number
    pageSize: number
  }
}

interface RevokeBatchResponse {
  code: 200
  data: {
    batchId: string
    revokedCount: number
  }
}

/** 分页查询卡密列表 */
export function listCdkCodes(params: ListCdkParams): Promise<ListCdkResponse> {
  return request.get('/admin/cdk-codes', { params })
}

/** 批次作废 */
export function revokeBatch(batchId: string): Promise<RevokeBatchResponse> {
  return request.put('/admin/cdk-codes/revoke-batch', { batchId })
}

/** 导出卡密（使用 fetch 绕过 axios 拦截器） */
export async function exportCdkCodes(params: Omit<ListCdkParams, 'page' | 'pageSize'>, format: 'csv' | 'txt'): Promise<void> {
  const token = localStorage.getItem('admin_token')
  const queryEntries = Object.entries({ format, ...params }).filter(([, v]) => v)
  const query = new URLSearchParams(queryEntries as [string, string][]).toString()

  const response = await fetch(`/api/admin/cdk-codes/export?${query}`, {
    headers: { Authorization: `Bearer ${token || ''}` },
  })

  if (!response.ok) {
    let errMsg = '导出失败'
    try {
      const errData = await response.json()
      errMsg = errData.message || errMsg
    } catch {
      // 非 JSON 响应，使用默认消息
    }
    throw new Error(errMsg)
  }

  const blob = await response.blob()
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  const disposition = response.headers.get('Content-Disposition') || ''
  const filenameMatch = disposition.match(/filename="?([^"]+)"?/)
  a.download = filenameMatch ? filenameMatch[1] : `cdk-export-${Date.now()}.${format}`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
