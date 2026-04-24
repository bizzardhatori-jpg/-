<script setup lang="ts">
import { computed } from 'vue'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoomStore } from '@/stores/room'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import { useToast } from '@/shared/composables/useToast'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import BaseButton from '@/shared/components/BaseButton.vue'
import router from '@/router'

const { socket, latency, connectionStatus } = useWebSocket()
const roomStore = useRoomStore()
const { confirm } = useConfirmDialog()
const toast = useToast()

const statusColor = computed(() =>
  connectionStatus.value === 'connected' ? '#4caf50' : '#f44336'
)

const statusText = computed(() => {
  if (connectionStatus.value === 'connected') {
    return `${latency.value}ms`
  }
  if (connectionStatus.value === 'reconnecting') {
    return '重连中...'
  }
  return '--'
})

const statusLabel = computed(() => {
  if (connectionStatus.value === 'connected') return '已连接'
  if (connectionStatus.value === 'reconnecting') return '网络断开，正在重连...'
  return '已断开'
})

async function copyRoomInfo() {
  if (!roomStore.roomId) return
  try {
    await navigator.clipboard.writeText(`房间号: ${roomStore.roomId}`)
    toast.success('房间信息已复制')
  } catch {
    toast.error('复制失败')
  }
}

async function handleLeaveRoom() {
  const confirmed = await confirm({
    title: '退出房间',
    message: '确定要退出当前房间吗？',
    confirmText: '退出',
    confirmVariant: 'danger',
  })

  if (confirmed && socket.value && roomStore.roomId) {
    socket.value.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: roomStore.roomId })
    // 主动退出：立即清理本地状态并跳转
    roomStore.clearRoom()
    router.replace('/lobby')
    toast.info('已退出房间')
  }
}
</script>

<template>
  <div class="status-bar">
    <!-- 状态指示灯 -->
    <div class="status-indicator">
      <span
        class="status-dot"
        :class="{ blink: connectionStatus === 'reconnecting' || connectionStatus === 'disconnected' }"
        :style="{ backgroundColor: statusColor }"
      />
      <span class="status-label">{{ statusLabel }}</span>
    </div>

    <!-- 延迟数值 -->
    <span class="latency">{{ statusText }}</span>

    <!-- 分隔线 -->
    <span class="divider" />

    <!-- 房间号 -->
    <span class="room-id" v-if="roomStore.roomId">
      房间 #{{ roomStore.roomId }}
    </span>

    <!-- 右侧操作 -->
    <div class="actions">
      <BaseButton size="sm" variant="secondary" @click="copyRoomInfo">
        复制房间信息
      </BaseButton>
      <BaseButton size="sm" variant="secondary" @click="handleLeaveRoom" class="leave-btn">
        退出房间
      </BaseButton>
    </div>
  </div>
</template>

<style scoped>
.status-bar {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 0 16px;
  height: 48px;
  background: #161b22;
  border-bottom: 1px solid #30363d;
  color: #c9d1d9;
  font-size: 13px;
}

@media (max-width: 800px) {
  .status-bar {
    height: 32px;
    gap: 8px;
    padding: 0 8px;
    font-size: 11px;
  }
}

.status-indicator {
  display: flex;
  align-items: center;
  gap: 6px;
}

.status-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.status-dot.blink {
  animation: blink 1s ease-in-out infinite;
}

@keyframes blink {
  0%, 100% { opacity: 1; }
  50% { opacity: 0.3; }
}

.status-label {
  color: #8b949e;
  white-space: nowrap;
}

.latency {
  font-family: monospace;
  color: #58a6ff;
  min-width: 50px;
}

.divider {
  width: 1px;
  height: 20px;
  background: #30363d;
  flex-shrink: 0;
}

.room-id {
  color: #c9d1d9;
  white-space: nowrap;
}

.actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.leave-btn :deep(button) {
  border-color: #f44336 !important;
  color: #f44336 !important;
}

.leave-btn :deep(button:hover) {
  background: rgba(244, 67, 54, 0.15) !important;
}
</style>
