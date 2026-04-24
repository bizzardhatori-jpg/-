<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoomStore } from '@/stores/room'
import { useToast } from '@/shared/composables/useToast'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

const { isConnected, connectionStatus, latency, socket } = useWebSocket()
const roomStore = useRoomStore()
const router = useRouter()
const toast = useToast()
const copied = ref(false)

// 防抢焦点（置底模式）
const noActivate = ref(false)

async function toggleNoActivate() {
  noActivate.value = !noActivate.value
  try {
    await (window as any).electron?.setNoActivate?.(noActivate.value)
  } catch {
    // 静默处理
  }
}

// 使用 socket 实际连接状态作为主要判断依据，connectionStatus ref 作为补充
const actuallyConnected = computed(() =>
  isConnected.value || socket.value?.connected === true
)

const statusText = computed(() => {
  if (actuallyConnected.value) return '实时同步中'
  if (connectionStatus.value === 'reconnecting') return '重连中...'
  return '网络断开'
})

const statusRole = computed(() =>
  actuallyConnected.value ? 'status' : 'alert'
)

const statusAriaLive = computed(() =>
  actuallyConnected.value ? 'polite' : 'assertive'
)

const dotClass = computed(() => {
  if (actuallyConnected.value) return 'bg-green-500'
  if (connectionStatus.value === 'reconnecting') return 'bg-yellow-500'
  return 'bg-red-500'
})

async function copyRoomId() {
  if (!roomStore.roomId) return
  try {
    await navigator.clipboard.writeText(roomStore.roomId)
    copied.value = true
    setTimeout(() => { copied.value = false }, 1500)
  } catch {
    toast.error('复制失败')
  }
}

function handleLeave() {
  if (!roomStore.roomId) return
  socket.value?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: roomStore.roomId })
  roomStore.clearRoom()
  router.replace('/lobby')
}
</script>

<template>
  <header
    data-testid="status-bar"
    class="flex items-center justify-between px-4 bg-header border-b border-grid"
  >
    <!-- 左：连接状态 -->
    <span
      :role="statusRole"
      :aria-live="statusAriaLive"
      class="flex items-center gap-1.5 text-secondary text-xs"
    >
      <span
        class="inline-block w-2 h-2 rounded-full animate-pulse"
        :class="dotClass"
        aria-hidden="true"
      />
      <span class="hidden md:inline">{{ statusText }}</span>
      <span class="md:hidden">{{ connectionStatus === 'connected' ? '同步中' : statusText }}</span>
      <template v-if="actuallyConnected">
        <span class="text-secondary/60 hidden md:inline">· 延迟 {{ latency || '...' }}ms</span>
        <span class="text-secondary/60 md:hidden">{{ latency || '...' }}ms</span>
      </template>
    </span>

    <!-- 中：房间号 + 复制 -->
    <span v-if="roomStore.roomId" class="flex items-center gap-1.5 text-sm font-medium text-data">
      <span class="hidden md:inline">房间 {{ roomStore.roomId }}</span>
      <span class="md:hidden">{{ roomStore.roomId }}</span>
      <span
        class="cursor-pointer text-xs transition-colors"
        style="color: #58a6ff;"
        @click="copyRoomId"
      >
        {{ copied ? '已复制' : '📋 复制' }}
      </span>
    </span>

    <!-- 右：置底开关 + 退出房间 -->
    <span class="flex items-center gap-3">
      <span
        :title="noActivate ? '置底模式：已开启（点击不抢焦点）' : '置底模式：已关闭（点击开启后不遮挡游戏）'"
        class="cursor-pointer text-xs font-medium px-1.5 py-0.5 rounded transition-colors"
        :class="noActivate
          ? 'bg-primary text-white'
          : 'text-secondary hover:text-data'"
        @click="toggleNoActivate"
      >
        {{ noActivate ? '🔒 置底' : '📌 置底' }}
      </span>
      <span
        class="cursor-pointer text-xs font-medium transition-colors"
        style="color: #f44336;"
        @click="handleLeave"
      >
        <span class="hidden md:inline">退出房间</span>
        <span class="md:hidden">退出</span>
      </span>
    </span>
  </header>
</template>
