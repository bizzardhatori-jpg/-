<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useConfigStore } from '@/stores/config'
import { useRoomStore } from '@/stores/room'
import { useApi } from '@/shared/composables/useApi'
import UserProfilePanel from './UserProfilePanel.vue'
import JoinRoomCard from './JoinRoomCard.vue'
import CreateRoomCard from './CreateRoomCard.vue'
import VipBanner from '@/shared/components/VipBanner.vue'
import CdkInput from '@/features/auth/CdkInput.vue'
import DrugTemplateEditor from '@/features/settings/DrugTemplateEditor.vue'
import LoadingSpinner from '@/shared/components/LoadingSpinner.vue'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

const authStore = useAuthStore()
const configStore = useConfigStore()
const roomStore = useRoomStore()
const apiClient = useApi()
const showCdkInput = ref(false)
const showTemplateEditor = ref(false)
const { isConnected, connect, disconnect, socket } = useWebSocket()
const router = useRouter()

// 活跃房间检测
const activeRoom = ref<{ roomId: string; hostUsername: string; memberCount: number } | null>(null)

async function checkActiveRoom() {
  try {
    const res = await apiClient.get('/api/rooms/active')
    const data = res.data.data
    if (data.hasActiveRoom) {
      activeRoom.value = {
        roomId: data.roomId,
        hostUsername: data.hostUsername,
        memberCount: data.memberCount,
      }
    }
  } catch {
    // 静默忽略
  }
}

async function rejoinRoom() {
  if (!activeRoom.value) return
  const { roomId, hostUsername } = activeRoom.value
  const isHost = hostUsername === authStore.user?.username

  if (isHost) {
    // 当前用户是房主 → 恢复房主身份
    roomStore.setCreatedRoom(roomId, '', hostUsername, [
      { userId: authStore.userId!, username: authStore.user!.username, isHost: true, isOnline: true },
    ])
  } else {
    // 当前用户是成员
    roomStore.setJoinedRoom({
      roomId,
      hostUsername,
      members: [{ userId: authStore.userId!, username: authStore.user!.username, isHost: false, isOnline: true }],
    })
  }

  if (socket.value?.connected) {
    socket.value.emit(SOCKET_EVENTS.ROOM_JOIN, { roomId })
  }
  router.replace('/battle')
}

function dismissActiveRoom() {
  activeRoom.value = null
}

async function handleLogout() {
  disconnect()
  await authStore.clearAuth()
  router.replace('/login')
}

onMounted(() => {
  connect()
  configStore.fetchDictionary()
  if (authStore.isVip) {
    configStore.fetchCloudTemplate()
  }
  checkActiveRoom()
})

// WebSocket 不在此处断开 — 页面跳转到 BattlePage 时需保持连接
</script>

<template>
  <LoadingSpinner v-if="!isConnected" message="正在连接服务器..." />

  <div v-else class="flex h-screen" style="background: #0d1117;">
    <!-- 左侧栏 240px -->
    <aside class="w-60 shrink-0 px-6 py-12 flex flex-col overflow-y-auto" style="background: #0d1117;">
      <UserProfilePanel />
      <VipBanner class="mt-4" @activate-click="showCdkInput = true" />
      <CdkInput v-if="!authStore.isVip || authStore.isVipExpired || showCdkInput" class="mt-3" />

      <nav class="flex flex-col gap-1 mt-6">
        <button
          class="w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors"
          style="color: #8b949e;"
          @mouseenter="($event.currentTarget as HTMLElement).style.backgroundColor = '#161b22'; ($event.currentTarget as HTMLElement).style.color = '#e0e0e0'"
          @mouseleave="($event.currentTarget as HTMLElement).style.backgroundColor = ''; ($event.currentTarget as HTMLElement).style.color = '#8b949e'"
          @click="showTemplateEditor = true"
        >
          药品模板配置
        </button>
        <button
          class="w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors"
          style="color: #8b949e;"
          @mouseenter="($event.currentTarget as HTMLElement).style.backgroundColor = '#161b22'; ($event.currentTarget as HTMLElement).style.color = '#e0e0e0'"
          @mouseleave="($event.currentTarget as HTMLElement).style.backgroundColor = ''; ($event.currentTarget as HTMLElement).style.color = '#8b949e'"
          @click="router.push('/history')"
        >
          历史记录
        </button>
        <button
          class="w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors"
          style="color: #8b949e;"
          @mouseenter="($event.currentTarget as HTMLElement).style.backgroundColor = '#161b22'; ($event.currentTarget as HTMLElement).style.color = '#e0e0e0'"
          @mouseleave="($event.currentTarget as HTMLElement).style.backgroundColor = ''; ($event.currentTarget as HTMLElement).style.color = '#8b949e'"
          @click="showCdkInput = !showCdkInput"
        >
          激活卡密
        </button>
        <button
          class="w-full text-left text-[13px] py-2.5 px-3 rounded-md transition-colors"
          style="color: #8b949e;"
          @mouseenter="($event.currentTarget as HTMLElement).style.backgroundColor = '#161b22'; ($event.currentTarget as HTMLElement).style.color = '#e0e0e0'"
          @mouseleave="($event.currentTarget as HTMLElement).style.backgroundColor = ''; ($event.currentTarget as HTMLElement).style.color = '#8b949e'"
          @click="handleLogout"
        >
          退出登录
        </button>
      </nav>
    </aside>

    <!-- 右侧主区 -->
    <main class="flex-1 flex flex-col items-center justify-center gap-4 p-8">
      <!-- 活跃房间恢复提示 -->
      <div
        v-if="activeRoom"
        class="w-full max-w-xl rounded-lg p-5 flex items-center justify-between"
        style="background: #1c2333; border: 1px solid #58a6ff;"
      >
        <div>
          <p class="text-sm font-medium" style="color: #e6edf3;">
            检测到进行中的房间 <span style="color: #58a6ff; font-weight: 700;">{{ activeRoom.roomId }}</span>
          </p>
          <p class="text-xs mt-1" style="color: #8b949e;">
            房主: {{ activeRoom.hostUsername }} · {{ activeRoom.memberCount }} 人在线
          </p>
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <button
            class="px-4 py-1.5 rounded-md text-sm font-medium text-white"
            style="background: #238636;"
            @click="rejoinRoom"
          >
            重新加入
          </button>
          <button
            class="px-3 py-1.5 rounded-md text-sm"
            style="color: #8b949e; border: 1px solid #30363d;"
            @click="dismissActiveRoom"
          >
            忽略
          </button>
        </div>
      </div>

      <JoinRoomCard />
      <CreateRoomCard />
    </main>
  </div>

  <DrugTemplateEditor v-if="showTemplateEditor" @close="showTemplateEditor = false" />
</template>
