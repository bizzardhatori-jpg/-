import { ref } from 'vue'
import { io, type Socket } from 'socket.io-client'
import { useAuthStore } from '@/stores/auth'
import { useRoomStore } from '@/stores/room'
import { useConfigStore } from '@/stores/config'
import { useDrugGridStore } from '@/stores/drugGrid'
import { useToast } from '@/shared/composables/useToast'
import { useOperationLog } from '@/features/drug-grid/useOperationLog'
import { useRoundReset } from '@/features/drug-grid/useRoundReset'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import router from '@/router'

const socket = ref<Socket | null>(null)
const isConnected = ref(false)
const latency = ref(0)
const connectionStatus = ref<'connected' | 'disconnected' | 'reconnecting'>('disconnected')

let pingInterval: ReturnType<typeof setInterval> | null = null

function clearPingInterval() {
  if (pingInterval) {
    clearInterval(pingInterval)
    pingInterval = null
  }
}

function startPingInterval() {
  clearPingInterval()
  pingInterval = setInterval(() => {
    if (socket.value?.connected) {
      socket.value.emit(SOCKET_EVENTS.PING_LATENCY, { timestamp: Date.now() })
    }
  }, 2000)
}

export function useWebSocket() {
  const authStore = useAuthStore()
  const roomStore = useRoomStore()
  const drugGridStore = useDrugGridStore()
  const toast = useToast()

  function connect() {
    if (socket.value?.connected) return
    if (!authStore.token) return

    const serverUrl = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'

    // 补丁 4：动态 auth 回调 — 每次重连握手都会调用此函数，
    // 确保拿到 CDK 激活后的最新 Token，而非连接时的旧快照
    socket.value = io(serverUrl, {
      auth: (cb) => {
        cb({ token: authStore.token })
      },
    })

    socket.value.on('connect', () => {
      isConnected.value = true
      connectionStatus.value = 'connected'
      // 启动心跳定时器
      startPingInterval()

      // Story 5-5: 重连判定 — roomStore.roomId 存在说明断线前在房间中
      if (roomStore.roomId) {
        drugGridStore.startSync()
        socket.value!.emit(SOCKET_EVENTS.ROOM_REJOIN, { roomId: roomStore.roomId })
      }
    })

    socket.value.on('disconnect', (reason) => {
      isConnected.value = false
      // 补丁 2：立即清理定时器，防止幽灵 ping
      clearPingInterval()
      latency.value = 0

      // 补丁 3：根据 reason 判断是否可自动重连
      if (reason === 'io server disconnect') {
        // 服务端主动断开（鉴权失败/被踢），Socket.io 不会自动重连
        connectionStatus.value = 'disconnected'
      } else {
        // transport close / ping timeout 等 → Socket.io 自动重连
        connectionStatus.value = 'reconnecting'
      }
    })

    // 补丁 4：EMA 平滑延迟计算
    socket.value.on(SOCKET_EVENTS.PONG_LATENCY, (data: { timestamp: number }) => {
      const currentRtt = Date.now() - data.timestamp
      if (latency.value === 0) {
        latency.value = currentRtt
      } else {
        latency.value = Math.round(latency.value * 0.7 + currentRtt * 0.3)
      }
    })

    socket.value.on('connect_error', (err) => {
      if (err.message === 'AUTH_FAILED') {
        // 补丁 3：必须先 disconnect 掐断自动重连，否则底层引擎会带错误 Token 疯狂重试
        disconnect()
        authStore.clearAuth()
        router.replace('/login')
      }
    })

    // 互踢处理 (AC-5)
    socket.value.on(SOCKET_EVENTS.AUTH_FORCE_LOGOUT, (data: { message: string }) => {
      // 补丁 2：绝对禁止 window.alert（阻塞 Electron 渲染进程）
      // 先清理后通知，保证客户端不会停留在僵死状态
      disconnect()
      authStore.clearAuth()
      router.replace('/login')
      // Toast 提示放在清理操作之后
      toast.error(data.message || '您的账号已在其他设备登录')
    })

    // 房间解散事件 (AC-4)：房主退出导致房间解散
    socket.value.on(SOCKET_EVENTS.ROOM_DISSOLVED, (data: { message: string }) => {
      // Story 3-6: Store 泄漏阻断 — 跳转前清理两个 Store
      roomStore.clearRoom()
      drugGridStore.gridData = {}
      router.replace('/lobby')
      toast.info(data.message || '房间已解散')
    })

    // Story 3-6 AC-4: 被踢者收到单播通知
    socket.value.on(SOCKET_EVENTS.MEMBER_KICKED, (data: { message: string }) => {
      // Store 泄漏阻断 — 跳转前清理两个 Store
      roomStore.clearRoom()
      drugGridStore.gridData = {}
      router.replace('/lobby')
      toast.error(data.message || '您已被房主移出房间')
    })

    // 成员离开事件 (AC-3)：更新本地成员列表
    socket.value.on(SOCKET_EVENTS.MEMBER_LEFT, (data: { userId: number; username: string }) => {
      roomStore.removeMember(data.userId)
    })

    // Story 3-3: 新成员加入事件 — 更新本地成员列表
    socket.value.on(SOCKET_EVENTS.MEMBER_JOINED, (data: { userId: number; username: string; isHost: boolean }) => {
      roomStore.addMember({ userId: data.userId, username: data.username, isHost: data.isHost, isOnline: true })
    })

    // Story 5-7: 药品更新广播 — 服务端权威模式 + 操作日志 + 本地文件
    socket.value.on(SOCKET_EVENTS.DRUG_UPDATED, (payload: {
      targetIndex: number
      drugKey: string
      newValue: number
      operatorUsername: string
      timestamp: number
    }) => {
      // 1. 先读旧值（必须在 applyServerUpdate 之前）
      const gridKey = `${payload.targetIndex}:${payload.drugKey}`
      const oldValue = drugGridStore.gridData[gridKey] ?? 0

      // 2. 通过 Action 更新网格数据（兼容 5.5 isSyncing 锁 + syncBuffer）
      drugGridStore.applyServerUpdate(
        payload.targetIndex,
        payload.drugKey,
        payload.newValue,
        payload.operatorUsername
      )

      // 3. 计算真实 diff，拦截幽灵日志（diff === 0 时不产生任何日志）
      const diff = payload.newValue - oldValue
      if (diff === 0) return

      const delta: 1 | -1 = diff > 0 ? 1 : -1

      // 4. 解析可读名称
      const configStore = useConfigStore()
      const targetName = roomStore.targetNames[payload.targetIndex]
        || configStore.currentTemplate.targets[payload.targetIndex]
        || `目标${payload.targetIndex + 1}`

      const drugConfig = configStore.activeDrugColumns.find(d => d.key === payload.drugKey)
      const drugName = drugConfig?.name || payload.drugKey

      // 5. 添加操作日志（Story 5-7 AC3）
      const { addLog } = useOperationLog()
      addLog({
        timestamp: new Date(payload.timestamp),
        username: payload.operatorUsername,
        targetName,
        drugName,
        delta,
      })

      // 6. 写入本地日志文件（Story 5-7 AC4 FR-309）
      if (window.log) {
        window.log.info(
          `[DRUG_OP] ${payload.operatorUsername} ${delta > 0 ? '+1' : '-1'} target:${targetName} drug:${drugName}`
        )
      }
    })

    // Story 5-5: 重连快照恢复（Story 5-6: 含 targetNames 同步）
    socket.value.on(SOCKET_EVENTS.ROOM_REJOINED, (payload: { gridData: Record<string, string>; targetNames?: string[] }) => {
      drugGridStore.applySnapshot(payload.gridData)
      if (payload.targetNames && payload.targetNames.length > 0) {
        roomStore.targetNames = payload.targetNames
      }
    })

    // Story 5-6: 房主修改目标称呼 → 实时同步到所有成员
    socket.value.on(
      SOCKET_EVENTS.TARGET_UPDATED,
      (data: { targetIndex: number; newName: string }) => {
        roomStore.updateTargetName(data.targetIndex, data.newName)
      },
    )

    // Story 5-5: rejoin 失败处理 — 必须先释放 isSyncing 死锁再清 Store
    socket.value.on(SOCKET_EVENTS.ERROR_ROOM, (data: { message: string }) => {
      // 仅在 isSyncing 期间收到 error:room 时处理（说明 rejoin 失败）
      if (drugGridStore.isSyncing) {
        drugGridStore.isSyncing = false
        drugGridStore.syncBuffer = []
        roomStore.clearRoom()
        drugGridStore.gridData = {}
        router.replace('/lobby')
        toast.error(data.message || '重新加入房间失败')
      }
    })

    // Story 6-1: 新局重置 — 全面清零
    socket.value.on(SOCKET_EVENTS.DRUG_CLEARED, () => {
      drugGridStore.initGrid()
      const { clearLogs } = useOperationLog()
      clearLogs()
      const { endReset } = useRoundReset()
      endReset()
      toast.success('新局已开始')
      if (window.log) {
        window.log.info('[ROUND_RESET] 新局已开始')
      }
    })

    // Story 6.2: 清零前快照 → SQLite 归档
    socket.value.on(SOCKET_EVENTS.ROUND_SNAPSHOT, (payload: { gridData: Record<string, string>; targetNames: string[] }) => {
      // 空对局拦截 — 没有任何记药操作的对局无复盘价值
      if (!payload.gridData || Object.keys(payload.gridData).length === 0) {
        if (window.log) {
          window.log.info('[ROUND_SNAPSHOT] 空对局，跳过归档')
        }
        return
      }

      // 收集当前药品列名映射（归档时固化，避免日后模板修改导致复盘失真）
      const configStore = useConfigStore()
      const drugNames = configStore.activeDrugColumns.map(d => ({
        key: d.key,
        name: d.name,
      }))

      // 通过 IPC 归档到主进程 SQLite
      if (window.electron?.historyDb) {
        window.electron.historyDb.saveRound({
          roomId: roomStore.roomId || 'unknown',
          timestamp: new Date().toISOString(),
          gridData: JSON.stringify(payload.gridData),
          targetNames: JSON.stringify(payload.targetNames),
          drugNames: JSON.stringify(drugNames),
        }).catch((err) => {
          if (window.log) {
            window.log.error('[ROUND_SNAPSHOT] 归档失败:', err)
          }
        })
      }

      if (window.log) {
        window.log.info(
          `[ROUND_SNAPSHOT] 归档完成, fields: ${Object.keys(payload.gridData).length}, targets: ${payload.targetNames.join(',')}`
        )
      }
    })
  }

  function disconnect() {
    // 清理心跳定时器
    clearPingInterval()
    latency.value = 0
    connectionStatus.value = 'disconnected'

    if (socket.value) {
      // 补丁 3：清除所有事件监听，防止页面切换时多次 connect() 导致内存泄漏
      socket.value.removeAllListeners()
      socket.value.disconnect()
      socket.value = null
    }
    isConnected.value = false
  }

  return { socket, isConnected, latency, connectionStatus, connect, disconnect }
}
