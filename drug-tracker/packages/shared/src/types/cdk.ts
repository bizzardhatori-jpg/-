/** CDK 时长类型 */
export enum CdkTimeType {
  DAY_1 = 'day_1',       // 1天
  DAY_30 = 'day_30',     // 30天
  DAY_90 = 'day_90',     // 90天
}

/** CDK 状态 */
export enum CdkStatus {
  UNUSED = 'unused',
  USED = 'used',
  REVOKED = 'revoked',
}

/** CDK 卡密（骨架，Epic 2/7 填充完整字段） */
export interface CdkCode {
  code: string
  status: CdkStatus
  timeType: CdkTimeType
  activatedBy?: number | null
  activatedAt?: string | null
}
