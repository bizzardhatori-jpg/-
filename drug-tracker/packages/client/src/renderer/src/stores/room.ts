import { ref, computed } from 'vue'
import { defineStore } from 'pinia'
import { useAuthStore } from './auth'
import type { RoomMember } from '@drug-tracker/shared'

const DEFAULT_TARGET_NAMES = ['一速', '二速', '物理', '法系', '化生']

export const useRoomStore = defineStore('room', () => {
  // state
  const roomId = ref<string | null>(null)
  const members = ref<RoomMember[]>([])
  const connectionStatus = ref<'disconnected' | 'connecting' | 'connected'>('disconnected')
  const targetNames = ref<string[]>([])
  const password = ref<string | null>(null)
  const hostUsername = ref<string | null>(null)

  const isCurrentUserHost = computed(() => {
    const authStore = useAuthStore()
    return members.value.some(
      (m) => m.userId === authStore.userId && m.isHost
    )
  })

  function setRoom(id: string, memberList: RoomMember[], names?: string[]) {
    roomId.value = id
    members.value = memberList
    targetNames.value = names ?? []
  }

  /** Story 3.3: 创建房间后设置状态 */
  function setCreatedRoom(id: string, pwd: string, host: string, memberList: RoomMember[]) {
    roomId.value = id
    password.value = pwd
    hostUsername.value = host
    members.value = memberList
    targetNames.value = []
  }

  /** Story 3.4: 加入房间后设置状态 */
  function setJoinedRoom(data: { roomId: string; hostUsername: string; members: RoomMember[] }) {
    roomId.value = data.roomId
    hostUsername.value = data.hostUsername
    members.value = data.members
    password.value = null
    targetNames.value = []
  }

  function clearRoom() {
    roomId.value = null
    members.value = []
    targetNames.value = []
    password.value = null
    hostUsername.value = null
  }

  function removeMember(userId: number) {
    members.value = members.value.filter((m) => m.userId !== userId)
  }

  function addMember(member: RoomMember) {
    const exists = members.value.some((m) => m.userId === member.userId)
    if (!exists) {
      members.value.push(member)
    }
  }

  function updateTargetName(targetIndex: number, newName: string) {
    if (targetIndex < 0 || targetIndex >= 5) return
    // 若 targetNames 为空，先初始化默认值
    if (targetNames.value.length === 0) {
      targetNames.value = [...DEFAULT_TARGET_NAMES]
    }
    targetNames.value[targetIndex] = newName
  }

  return {
    roomId, members, connectionStatus, targetNames, password, hostUsername,
    isCurrentUserHost,
    setRoom, setCreatedRoom, setJoinedRoom, clearRoom, removeMember, addMember, updateTargetName,
  }
})
