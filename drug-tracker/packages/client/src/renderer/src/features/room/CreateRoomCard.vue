<script setup lang="ts">
import { ref } from 'vue'
import { useApi } from '@/shared/composables/useApi'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useRoomStore } from '@/stores/room'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/shared/composables/useToast'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import { SOCKET_EVENTS, ROOM_PASSWORD_MIN_LENGTH, ROOM_PASSWORD_MAX_LENGTH } from '@drug-tracker/shared'
import type { ApiResponse } from '@drug-tracker/shared'
import router from '@/router'

const apiClient = useApi()
const { socket } = useWebSocket()
const roomStore = useRoomStore()
const authStore = useAuthStore()
const toast = useToast()
const { confirm } = useConfirmDialog()

const password = ref('')
const error = ref('')
const loading = ref(false)

const PASSWORD_REGEX = new RegExp(
  `^\\d{${ROOM_PASSWORD_MIN_LENGTH},${ROOM_PASSWORD_MAX_LENGTH}}$`
)

async function handleCreate() {
  if (!password.value) {
    toast.error('请设置房间密码')
    return
  }
  if (!PASSWORD_REGEX.test(password.value)) {
    error.value = `密码须为 ${ROOM_PASSWORD_MIN_LENGTH}-${ROOM_PASSWORD_MAX_LENGTH} 位纯数字`
    return
  }
  if (loading.value) return

  error.value = ''
  loading.value = true
  try {
    const res = await apiClient.post<ApiResponse<{ roomId: string; password: string }>>(
      '/api/rooms',
      { password: password.value }
    )
    const { roomId, password: pwd } = res.data.data

    roomStore.setCreatedRoom(roomId, pwd, authStore.user!.username, [
      { userId: authStore.userId!, username: authStore.user!.username, isHost: true, isOnline: true },
    ])
    socket.value?.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId })
    toast.success('房间创建成功')
    router.replace('/battle')
  } catch (err: unknown) {
    // 409 ROOM_EXISTS：用户已有旧房间，询问是否退出旧房间再创建新房间
    const axiosErr = err as { response?: { data?: { error?: string; data?: { roomId?: string } } } }
    if (axiosErr.response?.data?.error === 'ROOM_EXISTS' && axiosErr.response.data.data?.roomId) {
      const existingRoomId = axiosErr.response.data.data.roomId
      const confirmed = await confirm({
        title: '存在进行中的房间',
        message: `您已有一个进行中的房间（${existingRoomId}）。需要先退出旧房间才能创建新房间。\n\n确定退出旧房间并创建新房间吗？`,
        confirmText: '退出旧房间并创建',
        confirmVariant: 'danger',
      })
      if (confirmed) {
        // 1. 退出旧房间
        socket.value?.emit(SOCKET_EVENTS.ROOM_LEAVE, { roomId: existingRoomId })
        roomStore.clearRoom()
        // 2. 等待服务端处理完 ROOM_LEAVE（清理 activeRoom 映射）
        await new Promise(resolve => setTimeout(resolve, 500))
        // 3. 重试创建
        loading.value = false
        await handleCreate()
      }
      return
    }
    const e = err as Error
    toast.error(e.message)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <!-- 非 VIP / VIP 过期：锁定态（设计稿方向 E） -->
  <div
    v-if="!authStore.isVip || authStore.isVipExpired"
    class="w-full max-w-xl rounded-lg p-6 opacity-50 cursor-not-allowed"
    style="background: #161b22; border: 1px solid #30363d;"
  >
    <h3 class="font-semibold mb-2 flex items-center gap-2" style="color: #e6edf3; font-size: 16px;">
      创建房间 <span style="font-size: 14px;">🔒</span>
    </h3>
    <p class="text-[13px] leading-relaxed" style="color: #8b949e;">
      {{ authStore.isVipExpired ? 'VIP 已过期，请续费后使用此功能' : '需要激活 VIP 后使用此功能' }}
    </p>
    <div class="flex items-center gap-1 text-xs mt-2" style="color: #8b949e;">
      🔒 需要 VIP 权限
    </div>
  </div>

  <!-- VIP 有效：正常态（设计稿方向 D） -->
  <div
    v-else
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
      创建房间
    </h3>
    <p class="text-[13px] leading-relaxed mb-3" style="color: #8b949e;">
      创建新房间并邀请队友加入（仅 VIP）
    </p>

    <!-- 横向输入行（设计稿方向 D） -->
    <div class="flex items-center gap-2">
      <input
        v-model="password"
        type="text"
        inputmode="numeric"
        :maxlength="ROOM_PASSWORD_MAX_LENGTH"
        placeholder="设置房间密码"
        class="flex-1 px-3 py-2 rounded-md text-sm outline-none transition-colors"
        style="background: #0d1117; border: 1px solid #30363d; color: #e6edf3;"
        @input="error = ''"
        @focus="($event.target as HTMLInputElement).style.borderColor = '#58a6ff'"
        @blur="($event.target as HTMLInputElement).style.borderColor = '#30363d'"
      />
      <button
        :disabled="loading || !password"
        class="shrink-0 px-4 py-2 rounded-md font-medium text-sm text-white transition-colors disabled:opacity-50"
        style="background: #238636;"
        @mouseenter="($event.currentTarget as HTMLElement).style.background = '#2ea043'"
        @mouseleave="($event.currentTarget as HTMLElement).style.background = '#238636'"
        @click="handleCreate"
      >
        {{ loading ? '创建中...' : '创建' }}
      </button>
    </div>
    <p v-if="error" class="text-xs mt-2" style="color: #f85149;">{{ error }}</p>
  </div>
</template>
