<script setup lang="ts">
import { computed } from 'vue'
import { useRoomStore } from '@/stores/room'
import { useAuthStore } from '@/stores/auth'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useConfirmDialog } from '@/shared/composables/useConfirmDialog'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import BaseButton from '@/shared/components/BaseButton.vue'

const roomStore = useRoomStore()
const authStore = useAuthStore()
const { socket } = useWebSocket()
const { confirm } = useConfirmDialog()

// AC-1: 判断当前用户是否为房主
const isHost = computed(() =>
  roomStore.members.some((m) => m.userId === authStore.userId && m.isHost),
)

async function handleKick(targetUserId: number, targetUsername: string) {
  // AC-2: 二次确认弹窗
  const confirmed = await confirm({
    title: '踢出成员',
    message: `确定要将「${targetUsername}」踢出房间吗？该成员本局将无法再次加入。`,
    confirmText: '踢出',
    confirmVariant: 'danger',
  })

  if (confirmed && socket.value && roomStore.roomId) {
    socket.value.emit(SOCKET_EVENTS.MEMBER_KICK, {
      roomId: roomStore.roomId,
      targetUserId,
    })
  }
}
</script>

<template>
  <!-- 补丁 2：响应式布局 — <800px 悬浮窗, >=800px 侧栏 -->
  <aside class="member-sidebar">
    <h3 class="sidebar-title">
      成员 ({{ roomStore.members.length }})
    </h3>

    <ul class="member-list">
      <li
        v-for="member in roomStore.members"
        :key="member.userId"
        class="member-item"
        :class="{ 'is-kickable': isHost && member.userId !== authStore.userId }"
      >
        <!-- 在线状态绿点 -->
        <span
          class="online-dot"
          :class="member.isOnline ? 'online' : 'offline'"
        />

        <span class="member-name">
          {{ member.username }}
          <span v-if="member.isHost" class="host-badge">房主</span>
        </span>

        <!-- AC-2: 仅房主可见，且不能对自己显示踢出按钮 -->
        <BaseButton
          v-if="isHost && member.userId !== authStore.userId"
          size="sm"
          variant="secondary"
          class="kick-btn"
          @click="handleKick(member.userId, member.username)"
        >
          踢出
        </BaseButton>
      </li>
    </ul>
  </aside>
</template>

<style scoped>
/* 标准模式 (>=800px): 右侧栏布局 */
.member-sidebar {
  width: 220px;
  display: flex;
  flex-direction: column;
  border-left: 1px solid #30363d;
  background: #161b22;
  overflow-y: auto;
}

/* 紧凑模式 (<800px): 隐藏成员列表 */
@media (max-width: 799px) {
  .member-sidebar {
    display: none;
  }
}

.sidebar-title {
  padding: 12px 12px 8px;
  font-size: 13px;
  font-weight: 600;
  color: #e6edf3;
  border-bottom: 1px solid #21262d;
}

.member-list {
  list-style: none;
  margin: 0;
  padding: 4px 0;
}

.member-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 12px;
  transition: background 0.15s;
}

.member-item:hover {
  background: rgba(48, 54, 61, 0.4);
}

/* 踢出按钮默认隐藏，hover 显示 */
.kick-btn {
  margin-left: auto;
  opacity: 0;
  transition: opacity 0.15s;
}

.member-item.is-kickable:hover .kick-btn {
  opacity: 1;
}

.kick-btn :deep(button) {
  border-color: #f44336 !important;
  color: #f44336 !important;
  font-size: 11px;
  padding: 2px 8px;
}

.kick-btn :deep(button:hover) {
  background: rgba(244, 67, 54, 0.15) !important;
}

.online-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.online-dot.online {
  background: #4caf50;
}

.online-dot.offline {
  background: #484f58;
}

.member-name {
  font-size: 13px;
  color: #c9d1d9;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.host-badge {
  font-size: 10px;
  color: #f0883e;
  margin-left: 4px;
}
</style>
