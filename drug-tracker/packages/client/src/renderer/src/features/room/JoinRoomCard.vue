<script setup lang="ts">
import { ref } from 'vue'
import { useApi } from '@/shared/composables/useApi'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoomStore } from '@/stores/room'
import { useToast } from '@/shared/composables/useToast'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import { SOCKET_EVENTS, isValidRoomId, isValidRoomPassword } from '@drug-tracker/shared'
import router from '@/router'

const apiClient = useApi()
const { socket } = useWebSocket()
const roomStore = useRoomStore()
const toast = useToast()
const { confirm } = useConfirmDialog()

const roomId = ref('')
const password = ref('')
const error = ref('')
const loading = ref(false)

async function handleJoin() {
  if (!roomId.value || !password.value) {
    toast.error('请填写房间号和密码')
    return
  }
  if (!isValidRoomId(roomId.value)) {
    error.value = '房间号为4-6位数字'
    return
  }
  if (!isValidRoomPassword(password.value)) {
    error.value = '密码为4-8位数字'
    return
  }
  error.value = ''
  loading.value = true
  try {
    const res = await apiClient.post('/api/rooms/join', {
      roomId: roomId.value,
      password: password.value,
    })
    roomStore.setJoinedRoom({
      roomId: res.data.data.roomId,
      hostUsername: res.data.data.hostUsername || '',
      members: res.data.data.members,
    })
    socket.value?.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId: roomId.value })
    router.replace('/battle')
  } catch (err: unknown) {
    // 409 ROOM_EXISTS：用户已有旧房间，询问是否退出旧房间再加入新房间
    const axiosErr = err as { response?: { data?: { error?: string; data?: { roomId?: string } } } }
    if (axiosErr.response?.data?.error === 'ROOM_EXISTS' && axiosErr.response.data.data?.roomId) {
      const existingRoomId = axiosErr.response.data.data.roomId
      const confirmed = await confirm({
        title: '存在进行中的房间',
        message: `您已有一个进行中的房间（${existingRoomId}）。需要先退出旧房间才能加入新房间。\n\n确定退出旧房间并加入新房间吗？`,
        confirmText: '退出旧房间并加入',
        confirmVariant: 'danger',
      })
      if (confirmed) {
        socket.value?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: existingRoomId })
        roomStore.clearRoom()
        await new Promise(resolve => setTimeout(resolve, 500))
        loading.value = false
        await handleJoin()
      }
      return
    }
    const message = err instanceof Error ? err.message : '加入房间失败'
    toast.error(message)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div
    class="w-full max-w-xl rounded-lg p-6 cursor-pointer transition-all duration-200"
    style="background: #161b22; border: 1px solid #30363d;"
    @mouseenter="
      ($event.currentTarget as HTMLElement).style.borderColor = '#58a6ff';
      ($event.currentTarget as HTMLElement).style.background = '#1c2333';
      ($event.currentTarget as HTMLElement).style.transform = 'translateY(-2px)';
      ($event.currentTarget as HTMLElement).style.boxShadow = '0 4px 16px rgba(0,0,0,0.3)';
    "
    @mouseleave="
      ($event.currentTarget as HTMLElement).style.borderColor = '#30363d';
      ($event.currentTarget as HTMLElement).style.background = '#161b22';
      ($event.currentTarget as HTMLElement).style.transform = '';
      ($event.currentTarget as HTMLElement).style.boxShadow = '';
    "
  >
    <h3 class="font-semibold mb-2" style="color: #e6edf3; font-size: 16px;">
      加入房间
    </h3>
    <p class="text-[13px] leading-relaxed mb-3" style="color: #8b949e;">
      输入房号和密码，加入队友创建的房间
    </p>

    <!-- 横向输入行（设计稿方向 D） -->
    <div class="flex items-center gap-2">
      <input
        v-model="roomId"
        type="text"
        maxlength="6"
        placeholder="房号"
        class="w-[100px] shrink-0 px-3 py-2 rounded-md text-sm outline-none transition-colors"
        style="background: #0d1117; border: 1px solid #30363d; color: #e6edf3;"
        @focus="($event.target as HTMLInputElement).style.borderColor = '#58a6ff'"
        @blur="($event.target as HTMLInputElement).style.borderColor = '#30363d'"
      />
      <input
        v-model="password"
        type="password"
        maxlength="8"
        placeholder="密码"
        class="flex-1 px-3 py-2 rounded-md text-sm outline-none transition-colors"
        style="background: #0d1117; border: 1px solid #30363d; color: #e6edf3;"
        @focus="($event.target as HTMLInputElement).style.borderColor = '#58a6ff'"
        @blur="($event.target as HTMLInputElement).style.borderColor = '#30363d'"
      />
      <button
        :disabled="loading"
        class="shrink-0 px-4 py-2 rounded-md font-medium text-sm text-white transition-colors disabled:opacity-50"
        style="background: #238636;"
        @mouseenter="($event.currentTarget as HTMLElement).style.background = '#2ea043'"
        @mouseleave="($event.currentTarget as HTMLElement).style.background = '#238636'"
        @click="handleJoin"
      >
        {{ loading ? '加入中...' : '加入' }}
      </button>
    </div>
    <p v-if="error" class="text-xs mt-2" style="color: #f85149;">{{ error }}</p>
  </div>
</template>
