<script setup lang="ts">
import { useRoomStore } from '@/stores/room'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoundReset } from './useRoundReset'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import OperationLog from './OperationLog.vue'

const roomStore = useRoomStore()
const { confirm } = useConfirmDialog()
const { socket } = useWebSocket()
const { isResetting, startReset } = useRoundReset()

async function handleNewRound() {
  const confirmed = await confirm({
    title: '开启新局',
    message: '确认清空所有记药数据？此操作不可撤销。',
    confirmText: '确认清空',
    confirmVariant: 'danger',
  })

  if (!confirmed) return

  startReset()
  socket.value?.emit(SOCKET_EVENTS.ROUND_RESET, { roomId: roomStore.roomId })

  // 兜底：5 秒超时自动恢复，防止服务端异常时按钮永久锁死
  setTimeout(() => {
    isResetting.value = false
  }, 5000)
}
</script>

<template>
  <footer data-testid="control-bar" class="items-center justify-between px-3 bg-header text-secondary">
    <!-- 左侧：操作日志（可滚动） -->
    <div class="flex-1 overflow-y-auto mr-3 op-log-scroll">
      <OperationLog />
    </div>

    <!-- 右侧：开启新局按钮 -->
    <button
      v-if="roomStore.isCurrentUserHost"
      data-testid="new-round-btn"
      :disabled="isResetting"
      class="shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md
             hover:bg-danger/90 transition-colors disabled:opacity-50 disabled:cursor-not-allowed
             motion-reduce:transition-none"
      @click="handleNewRound"
    >
      {{ isResetting ? '重置中...' : '开启新局' }}
    </button>
    <button
      v-else
      data-testid="new-round-btn"
      disabled
      class="shrink-0 px-4 py-1.5 bg-danger text-white text-sm font-medium rounded-md opacity-50 cursor-not-allowed"
    >
      开启新局
    </button>
  </footer>
</template>

<style scoped>
/* 暗色主题自定义滚动条 */
.op-log-scroll {
  scrollbar-width: thin;
  scrollbar-color: #484f58 transparent;
}
.op-log-scroll::-webkit-scrollbar {
  width: 6px;
}
.op-log-scroll::-webkit-scrollbar-track {
  background: transparent;
}
.op-log-scroll::-webkit-scrollbar-thumb {
  background: #484f58;
  border-radius: 3px;
}
.op-log-scroll::-webkit-scrollbar-thumb:hover {
  background: #6e7681;
}
</style>
