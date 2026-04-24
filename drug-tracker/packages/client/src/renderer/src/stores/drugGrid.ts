import { ref, computed, type ComputedRef } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from '@/stores/auth'

export interface CellAnimation {
  type: 'self-flash' | 'sync-pulse'
  ts: number
}

export const useDrugGridStore = defineStore('drugGrid', () => {
  // state — 核心记药网格数据（高频热数据，独立隔离避免连带重渲染）
  // 键格式: `${targetIndex}:${drugKey}`，如 "0:dajin" 表示一速消耗大金的数量
  const gridData = ref<Record<string, number>>({})

  // 动效元数据：记录每格当前动效状态
  const cellAnimations = ref<Record<string, CellAnimation>>({})

  // Story 5-5: 同步锁与缓冲队列（断线重连快照恢复）
  const isSyncing = ref(false)
  const syncBuffer = ref<Array<{ targetIndex: number; drugKey: string; newValue: number; operatorUsername: string }>>([])
  // 横向统计：某目标所有药品消耗总和
  function rowTotal(targetIndex: number): ComputedRef<number> {
    return computed(() => {
      let sum = 0
      const prefix = `${targetIndex}:`
      for (const [key, val] of Object.entries(gridData.value)) {
        if (key.startsWith(prefix)) sum += val
      }
      return sum
    })
  }

  // 纵向统计：某药品所有目标消耗总和
  function colTotal(drugKey: string): ComputedRef<number> {
    return computed(() => {
      let sum = 0
      const suffix = `:${drugKey}`
      for (const [key, val] of Object.entries(gridData.value)) {
        if (key.endsWith(suffix)) sum += val
      }
      return sum
    })
  }

  // 空网格初始化（Story 6-1: 同时清空 syncBuffer 和 isSyncing，防止跨回合幽灵重放）
  function initGrid(): void {
    gridData.value = {}
    cellAnimations.value = {}
    syncBuffer.value = []
    isSyncing.value = false
  }

  // 服务端广播更新：以 newValue 覆写 gridData，标记动效类型
  function applyServerUpdate(targetIndex: number, drugKey: string, newValue: number, operatorUsername: string): void {
    // Story 5-5: isSyncing 时缓冲到 syncBuffer，避免被快照覆盖丢失
    if (isSyncing.value) {
      syncBuffer.value.push({ targetIndex, drugKey, newValue, operatorUsername })
      return
    }

    const key = `${targetIndex}:${drugKey}`
    gridData.value[key] = newValue

    // 区分自己操作 vs 队友操作
    const authStore = useAuthStore()
    const currentUser = authStore.user?.username
    if (operatorUsername !== currentUser) {
      cellAnimations.value[key] = { type: 'sync-pulse', ts: Date.now() }
    }
    // 自己操作时不覆写 cellAnimations（self-flash 已在 click 时触发）
  }

  // 点击时立即标记 self-flash（纯视觉反馈，不改 gridData）
  function triggerSelfFlash(targetIndex: number, drugKey: string): void {
    const key = `${targetIndex}:${drugKey}`
    cellAnimations.value[key] = { type: 'self-flash', ts: Date.now() }
  }

  // 动效播放完毕后由组件调用清除
  function clearAnimation(targetIndex: number, drugKey: string): void {
    const key = `${targetIndex}:${drugKey}`
    delete cellAnimations.value[key]
  }

  // Story 5-5: 开启同步锁（断线重连时调用）
  function startSync(): void {
    isSyncing.value = true
    syncBuffer.value = []
  }

  // Story 5-5: 快照恢复 — HGETALL 返回的 string 值转 number，全量替换后重放 buffer
  function applySnapshot(rawData: Record<string, string>): void {
    const parsed: Record<string, number> = {}
    for (const [key, val] of Object.entries(rawData)) {
      parsed[key] = parseInt(val, 10) || 0
    }
    gridData.value = parsed

    // 重放缓冲队列 — newValue 是绝对值，天然幂等
    syncBuffer.value.forEach((update) => {
      gridData.value[`${update.targetIndex}:${update.drugKey}`] = update.newValue
    })

    isSyncing.value = false
    syncBuffer.value = []
  }

  return {
    gridData, cellAnimations, isSyncing, syncBuffer,
    rowTotal, colTotal, initGrid,
    applyServerUpdate, triggerSelfFlash, clearAnimation,
    startSync, applySnapshot,
  }
})
