import request from './index'

export interface ActiveRoomItem {
  roomId: string
  hostUsername: string
  memberCount: number
  createdAt: string | null
}

interface ListRoomsResponse {
  code: 200
  data: ActiveRoomItem[]
}

// 在线房间列表
export function listActiveRooms(roomId?: string): Promise<ListRoomsResponse> {
  const params: Record<string, string> = {}
  if (roomId) params.roomId = roomId
  return request.get('/admin/rooms', { params })
}

interface DissolveResponse {
  code: 200
  data: {
    roomId: string
    memberCount: number
  }
}

// 强制解散房间
export function forceDissolveRoom(roomId: string): Promise<DissolveResponse> {
  return request.post(`/admin/rooms/${roomId}/dissolve`)
}
