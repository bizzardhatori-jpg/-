/** 药品字典条目 */
export interface DrugConfig {
  key: string
  name: string
  category: string
  sortOrder: number
}

/** +1/-1 操作载荷 */
export interface DrugIncrementPayload {
  targetIndex: number
  drugKey: string
  delta: 1 | -1
}

/** 服务端 → 客户端：drug:updated 广播载荷 */
export interface DrugUpdatedPayload {
  targetIndex: number
  drugKey: string
  newValue: number
  operatorUsername: string
  timestamp: number
}

/** VIP 云端药品模板（骨架，Epic 4 填充） */
export interface DrugTemplate {
  templateId?: string
  drugs: string[]        // drugKey 列表
  targets: string[]      // 目标称呼列表
}

/** 服务端 → 客户端：room:rejoined 快照载荷 */
export interface GridSnapshotPayload {
  gridData: Record<string, string>
  targetNames?: string[]
}
