import { describe, it, expect, vi, beforeEach } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { useRoomStore } from './room'
import type { RoomMember } from '@drug-tracker/shared'

// Mock authStore — useRoomStore 内部使用 useAuthStore
vi.mock('./auth', () => ({
  useAuthStore: () => ({
    userId: 1,
  }),
}))

describe('roomStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  const member1: RoomMember = { userId: 1, username: 'host', isHost: true, isOnline: true }
  const member2: RoomMember = { userId: 2, username: 'player', isHost: false, isOnline: true }

  describe('setRoom', () => {
    it('should set roomId, members, and targetNames when names provided', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1, member2], ['a', 'b', 'c', 'd', 'e'])

      expect(store.roomId).toBe('room-1')
      expect(store.members).toHaveLength(2)
      expect(store.targetNames).toEqual(['a', 'b', 'c', 'd', 'e'])
    })

    it('should default targetNames to empty array when names not provided', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1])

      expect(store.targetNames).toEqual([])
    })
  })

  describe('clearRoom', () => {
    it('should clear roomId, members, and targetNames', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1, member2], ['a', 'b', 'c', 'd', 'e'])
      store.clearRoom()

      expect(store.roomId).toBeNull()
      expect(store.members).toEqual([])
      expect(store.targetNames).toEqual([])
    })
  })

  describe('updateTargetName', () => {
    it('should update targetNames at specified index', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1], ['一速', '二速', '物理', '法系', '化生'])
      store.updateTargetName(1, '狮驼')

      expect(store.targetNames[1]).toBe('狮驼')
      expect(store.targetNames).toEqual(['一速', '狮驼', '物理', '法系', '化生'])
    })

    it('should auto-initialize default names when targetNames is empty', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1]) // targetNames = []
      store.updateTargetName(0, '封系')

      expect(store.targetNames).toEqual(['封系', '二速', '物理', '法系', '化生'])
    })

    it('should ignore update when targetIndex < 0', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1], ['一速', '二速', '物理', '法系', '化生'])
      store.updateTargetName(-1, '无效')

      expect(store.targetNames).toEqual(['一速', '二速', '物理', '法系', '化生'])
    })

    it('should ignore update when targetIndex >= 5', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1], ['一速', '二速', '物理', '法系', '化生'])
      store.updateTargetName(5, '无效')

      expect(store.targetNames).toEqual(['一速', '二速', '物理', '法系', '化生'])
    })
  })

  describe('isCurrentUserHost', () => {
    it('should return true when current user is host', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1, member2])

      expect(store.isCurrentUserHost).toBe(true)
    })

    it('should return false when current user is not host', () => {
      const store = useRoomStore()
      const nonHostMember: RoomMember = { userId: 1, username: 'host', isHost: false, isOnline: true }
      store.setRoom('room-1', [nonHostMember, member2])

      expect(store.isCurrentUserHost).toBe(false)
    })

    it('should return false when members is empty', () => {
      const store = useRoomStore()
      expect(store.isCurrentUserHost).toBe(false)
    })
  })

  describe('removeMember', () => {
    it('should remove member by userId', () => {
      const store = useRoomStore()
      store.setRoom('room-1', [member1, member2])
      store.removeMember(2)

      expect(store.members).toHaveLength(1)
      expect(store.members[0].userId).toBe(1)
    })
  })
})
