/**
 * Socket.io 事件名常量
 *
 * 命名规范（architecture.md）：
 * - 客户端→服务端（命令）: verb:noun
 * - 服务端→客户端（通知）: noun:verb-past
 * - 服务端→客户端（错误）: error:noun
 */
export const SOCKET_EVENTS = {
  // === 客户端 → 服务端（Commands） ===
  DRUG_INCREMENT: 'drug:increment',
  DRUG_DECREMENT: 'drug:decrement',
  ROOM_JOIN: 'room:join',
  ROOM_LEAVE: 'room:leave',
  ROOM_REJOIN: 'room:rejoin',
  MEMBER_KICK: 'member:kick',
  MEMBER_RENAME: 'member:rename',
  TARGET_UPDATE: 'target:update',
  ROUND_RESET: 'round:reset',

  // === 心跳（Ping/Pong） ===
  PING_LATENCY: 'ping:latency',
  PONG_LATENCY: 'pong:latency',

  // === 服务端 → 客户端（Notifications） ===
  DRUG_UPDATED: 'drug:updated',
  DRUG_CLEARED: 'drug:cleared',
  ROUND_SNAPSHOT: 'round:snapshot',
  ROOM_JOINED: 'room:joined',
  MEMBER_JOINED: 'member:joined',
  ROOM_REJOINED: 'room:rejoined',
  ROOM_DISSOLVED: 'room:dissolved',
  MEMBER_LEFT: 'room:member-left',
  MEMBER_KICKED: 'member:kicked',
  TARGET_UPDATED: 'target:updated',
  CONFIG_UPDATED: 'config:updated',

  // === 服务端 → 客户端（Errors） ===
  ERROR_AUTH: 'error:auth',
  ERROR_ROOM: 'error:room',
  ERROR_DRUG: 'error:drug',

  // === 特殊事件 ===
  AUTH_FORCE_LOGOUT: 'auth:force-logout',
} as const

/** Socket 事件名联合类型（用于类型安全） */
export type SocketEventName = typeof SOCKET_EVENTS[keyof typeof SOCKET_EVENTS]
