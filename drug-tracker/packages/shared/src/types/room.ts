/** 房间元数据（骨架，Epic 3 填充完整字段） */
export interface RoomMeta {
  roomId: string
  hostId: number
  hasPassword: boolean
  memberCount: number
  createdAt: string
}

/** 房间成员（骨架，Epic 3 填充） */
export interface RoomMember {
  userId: number
  username: string
  isHost: boolean
  isOnline: boolean
}

/** 加入房间请求体 */
export interface JoinRoomRequest {
  roomId: string
  password: string
}

/** 加入房间响应体 */
export interface JoinRoomResponse {
  roomId: string
  hostUsername: string
  members: RoomMember[]
}

/** 创建房间请求体 */
export interface CreateRoomRequest {
  password: string
}

/** 创建房间响应体 */
export interface CreateRoomResponse {
  roomId: string
  password: string
}

/** 房间加入 Socket 载荷 */
export interface RoomJoinPayload {
  roomId: string
}

/** 房主修改目标称呼 — 客户端→服务端 */
export interface TargetUpdatePayload {
  roomId: string
  targetIndex: number
  newName: string
}

/** 目标称呼更新广播 — 服务端→客户端 */
export interface TargetUpdatedPayload {
  targetIndex: number
  newName: string
}
