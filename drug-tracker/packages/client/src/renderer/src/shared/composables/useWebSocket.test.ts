import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { ref } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

// Mock socket.io-client
const mockSocket = {
  connected: false,
  on: vi.fn(),
  emit: vi.fn(),
  disconnect: vi.fn(),
  removeAllListeners: vi.fn(),
}

const mockIo = vi.fn(() => mockSocket)

vi.mock('socket.io-client', () => ({
  io: (...args: unknown[]) => mockIo(...args),
}))

// Mock router
const mockRouterReplace = vi.fn()
vi.mock('@/router', () => ({
  default: { replace: (...args: unknown[]) => mockRouterReplace(...args) },
}))

// Mock useToast
const mockToastError = vi.fn()
const mockToastInfo = vi.fn()
const mockToastSuccess = vi.fn()
vi.mock('@/shared/composables/useToast', () => ({
  useToast: () => ({
    success: (...args: unknown[]) => mockToastSuccess(...args),
    error: (...args: unknown[]) => mockToastError(...args),
    info: (...args: unknown[]) => mockToastInfo(...args),
  }),
}))

// Mock window.electron.tokenStorage
Object.defineProperty(globalThis, 'window', {
  value: {
    electron: {
      tokenStorage: { save: vi.fn(), load: vi.fn(), clear: vi.fn() },
    },
  },
  writable: true,
})

// Mock useRoundReset
const mockEndReset = vi.fn()
vi.mock('@/features/drug-grid/useRoundReset', () => ({
  useRoundReset: () => ({
    isResetting: ref(false),
    startReset: vi.fn(),
    endReset: (...args: unknown[]) => mockEndReset(...args),
  }),
}))

import { useWebSocket } from './useWebSocket'
import { useAuthStore } from '@/stores/auth'
import { useRoomStore } from '@/stores/room'
import { useDrugGridStore } from '@/stores/drugGrid'

describe('useWebSocket', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
    vi.clearAllMocks()
    vi.useFakeTimers()
    mockSocket.connected = false
    mockSocket.on.mockReset()
    mockSocket.emit.mockReset()

    // 重置模块级 singleton 状态
    const { socket, isConnected, latency, connectionStatus } = useWebSocket()
    if (socket.value) {
      socket.value = null
    }
    isConnected.value = false
    latency.value = 0
    connectionStatus.value = 'disconnected'
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  // ========== 原有测试（保持兼容） ==========

  it('should not connect when no token available (AC-1)', () => {
    const store = useAuthStore()
    store.token = null

    const { connect } = useWebSocket()
    connect()

    expect(mockIo).not.toHaveBeenCalled()
  })

  it('should connect with dynamic auth callback when token is available', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    expect(mockIo).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({
        auth: expect.any(Function),
      })
    )

    // 验证动态 auth 回调返回最新 token
    const authOption = mockIo.mock.calls[0][1].auth as (cb: (data: { token: string }) => void) => void
    let capturedToken = ''
    authOption((data) => { capturedToken = data.token })
    expect(capturedToken).toBe('test-jwt-token')
  })

  it('should not create duplicate connection when already connected', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    mockSocket.connected = true
    connect()

    expect(mockIo).toHaveBeenCalledTimes(1)
  })

  it('should register all expected listeners including new events', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    const events = mockSocket.on.mock.calls.map((call: unknown[]) => call[0])
    expect(events).toContain('connect')
    expect(events).toContain('disconnect')
    expect(events).toContain('connect_error')
    expect(events).toContain(SOCKET_EVENTS.AUTH_FORCE_LOGOUT)
    expect(events).toContain(SOCKET_EVENTS.PONG_LATENCY)
    expect(events).toContain(SOCKET_EVENTS.ROOM_DISSOLVED)
    expect(events).toContain(SOCKET_EVENTS.MEMBER_LEFT)
    expect(events).toContain(SOCKET_EVENTS.DRUG_UPDATED)
  })

  it('should handle connect_error with AUTH_FAILED', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    const connectErrorCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect_error'
    )
    const handler = connectErrorCall[1] as (err: Error) => void

    handler(new Error('AUTH_FAILED'))

    expect(mockSocket.removeAllListeners).toHaveBeenCalled()
    expect(mockSocket.disconnect).toHaveBeenCalled()
    expect(store.token).toBeNull()
    expect(mockRouterReplace).toHaveBeenCalledWith('/login')
  })

  it('should handle auth:force-logout', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    const forceLogoutCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.AUTH_FORCE_LOGOUT
    )
    const handler = forceLogoutCall[1] as (data: { message: string }) => void

    handler({ message: '您的账号已在其他设备登录' })

    expect(mockSocket.removeAllListeners).toHaveBeenCalled()
    expect(mockSocket.disconnect).toHaveBeenCalled()
    expect(store.token).toBeNull()
    expect(mockRouterReplace).toHaveBeenCalledWith('/login')
    expect(mockToastError).toHaveBeenCalledWith('您的账号已在其他设备登录')
  })

  it('should cleanup socket on disconnect()', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, disconnect, isConnected } = useWebSocket()
    connect()
    disconnect()

    expect(mockSocket.removeAllListeners).toHaveBeenCalled()
    expect(mockSocket.disconnect).toHaveBeenCalled()
    expect(isConnected.value).toBe(false)
  })

  // ========== 3.5 新增：心跳定时器测试 ==========

  it('should start ping interval on connect event and send PING_LATENCY', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    // 找到 connect handler
    const connectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect'
    )
    const handler = connectCall[1] as () => void

    // 模拟连接成功
    mockSocket.connected = true
    handler()

    // 推进 2 秒
    vi.advanceTimersByTime(2000)

    expect(mockSocket.emit).toHaveBeenCalledWith(
      SOCKET_EVENTS.PING_LATENCY,
      expect.objectContaining({ timestamp: expect.any(Number) })
    )
  })

  it('should clear ping interval on disconnect event — 防止幽灵定时器', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    // 触发 connect
    const connectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect'
    )
    mockSocket.connected = true
    ;(connectCall[1] as () => void)()

    // 触发 disconnect
    const disconnectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'disconnect'
    )
    ;(disconnectCall[1] as (reason: string) => void)('transport close')

    // 清除 emit 记录
    mockSocket.emit.mockClear()

    // 推进 10 秒，应该不再发 ping
    vi.advanceTimersByTime(10000)

    const pingSent = mockSocket.emit.mock.calls.some(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.PING_LATENCY
    )
    expect(pingSent).toBe(false)
  })

  it('should clear ping interval on manual disconnect() call', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, disconnect } = useWebSocket()
    connect()

    // 触发 connect 启动定时器
    const connectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect'
    )
    mockSocket.connected = true
    ;(connectCall[1] as () => void)()

    // 手动断开
    disconnect()
    mockSocket.emit.mockClear()

    // 推进 10 秒
    vi.advanceTimersByTime(10000)

    const pingSent = mockSocket.emit.mock.calls.some(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.PING_LATENCY
    )
    expect(pingSent).toBe(false)
  })

  // ========== 3.5 新增：EMA 平滑算法测试 ==========

  it('should set latency to raw RTT on first pong', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, latency } = useWebSocket()
    connect()

    const pongCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.PONG_LATENCY
    )
    const handler = pongCall[1] as (data: { timestamp: number }) => void

    // 模拟 50ms RTT
    const now = Date.now()
    vi.setSystemTime(now + 50)
    handler({ timestamp: now })

    expect(latency.value).toBe(50)
  })

  it('should apply EMA smoothing on subsequent pongs (alpha=0.3)', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, latency } = useWebSocket()
    connect()

    const pongCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.PONG_LATENCY
    )
    const handler = pongCall[1] as (data: { timestamp: number }) => void

    // 第一次: 50ms (直接赋值)
    let now = Date.now()
    vi.setSystemTime(now + 50)
    handler({ timestamp: now })
    expect(latency.value).toBe(50)

    // 第二次: 150ms → EMA = round(50 * 0.7 + 150 * 0.3) = round(35 + 45) = 80
    now = Date.now()
    vi.setSystemTime(now + 150)
    handler({ timestamp: now })
    expect(latency.value).toBe(80)

    // 第三次: 30ms → EMA = round(80 * 0.7 + 30 * 0.3) = round(56 + 9) = 65
    now = Date.now()
    vi.setSystemTime(now + 30)
    handler({ timestamp: now })
    expect(latency.value).toBe(65)
  })

  it('should reset latency to 0 on disconnect', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, latency } = useWebSocket()
    connect()

    latency.value = 50

    const disconnectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'disconnect'
    )
    ;(disconnectCall[1] as (reason: string) => void)('transport close')

    expect(latency.value).toBe(0)
  })

  // ========== 3.5 新增：连接状态测试 ==========

  it('should set connectionStatus to "connected" on connect', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, connectionStatus } = useWebSocket()
    connect()

    const connectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect'
    )
    ;(connectCall[1] as () => void)()

    expect(connectionStatus.value).toBe('connected')
  })

  it('should set connectionStatus to "reconnecting" on transport close', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, connectionStatus } = useWebSocket()
    connect()

    const disconnectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'disconnect'
    )
    ;(disconnectCall[1] as (reason: string) => void)('transport close')

    expect(connectionStatus.value).toBe('reconnecting')
  })

  it('should set connectionStatus to "disconnected" on server disconnect', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect, connectionStatus } = useWebSocket()
    connect()

    const disconnectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'disconnect'
    )
    ;(disconnectCall[1] as (reason: string) => void)('io server disconnect')

    expect(connectionStatus.value).toBe('disconnected')
  })

  // ========== 3.5 新增：房间事件测试 ==========

  it('should clear roomStore and navigate to /lobby on ROOM_DISSOLVED', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const roomStore = useRoomStore()
    roomStore.setRoom('1234', [{ userId: 1, username: 'p1', isHost: false, isOnline: true }])

    const { connect } = useWebSocket()
    connect()

    const dissolvedCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROOM_DISSOLVED
    )
    const handler = dissolvedCall[1] as (data: { message: string }) => void

    handler({ message: '房间已被房主解散' })

    expect(roomStore.roomId).toBeNull()
    expect(roomStore.members).toHaveLength(0)
    expect(mockRouterReplace).toHaveBeenCalledWith('/lobby')
    expect(mockToastInfo).toHaveBeenCalledWith('房间已被房主解散')
  })

  it('should remove member from roomStore on MEMBER_LEFT', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const roomStore = useRoomStore()
    roomStore.setRoom('1234', [
      { userId: 100, username: 'host', isHost: true, isOnline: true },
      { userId: 2, username: 'player2', isHost: false, isOnline: true },
    ])

    const { connect } = useWebSocket()
    connect()

    const memberLeftCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.MEMBER_LEFT
    )
    const handler = memberLeftCall[1] as (data: { userId: number; username: string }) => void

    handler({ userId: 2, username: 'player2' })

    expect(roomStore.members).toHaveLength(1)
    expect(roomStore.members[0].userId).toBe(100)
  })

  // ========== Story 5-3 新增：drug:updated 监听器测试 ==========

  it('should call drugGridStore.applyServerUpdate on DRUG_UPDATED event', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const drugGridStore = useDrugGridStore()
    const spy = vi.spyOn(drugGridStore, 'applyServerUpdate')

    const { connect } = useWebSocket()
    connect()

    const drugUpdatedCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.DRUG_UPDATED
    )
    expect(drugUpdatedCall).toBeDefined()

    const handler = drugUpdatedCall[1] as (payload: {
      targetIndex: number
      drugKey: string
      newValue: number
      operatorUsername: string
      timestamp: number
    }) => void

    handler({
      targetIndex: 2,
      drugKey: 'jiuzhuan',
      newValue: 5,
      operatorUsername: 'teammate',
      timestamp: Date.now(),
    })

    expect(spy).toHaveBeenCalledWith(2, 'jiuzhuan', 5, 'teammate')
  })

  // ========== Story 5-5 新增：重连 rejoin 流程测试 ==========

  it('should register ROOM_REJOINED and ERROR_ROOM listeners', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    const events = mockSocket.on.mock.calls.map((call: unknown[]) => call[0])
    expect(events).toContain(SOCKET_EVENTS.ROOM_REJOINED)
    expect(events).toContain(SOCKET_EVENTS.ERROR_ROOM)
  })

  it('should emit ROOM_REJOIN and startSync on reconnect (roomId exists)', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const roomStore = useRoomStore()
    roomStore.setRoom('room-999', [{ userId: 1, username: 'p1', isHost: false, isOnline: true }])
    const drugGridStore = useDrugGridStore()
    const startSyncSpy = vi.spyOn(drugGridStore, 'startSync')

    const { connect } = useWebSocket()
    connect()

    // 触发 connect（重连）
    const connectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect'
    )
    ;(connectCall[1] as () => void)()

    expect(startSyncSpy).toHaveBeenCalled()
    expect(mockSocket.emit).toHaveBeenCalledWith(SOCKET_EVENTS.ROOM_REJOIN, { roomId: 'room-999' })
  })

  it('should NOT emit ROOM_REJOIN on first connect (no roomId)', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const roomStore = useRoomStore()
    // roomId is null — first connect, not reconnect
    expect(roomStore.roomId).toBeNull()

    const { connect } = useWebSocket()
    connect()

    const connectCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === 'connect'
    )
    ;(connectCall[1] as () => void)()

    const rejoinEmitted = mockSocket.emit.mock.calls.some(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROOM_REJOIN
    )
    expect(rejoinEmitted).toBe(false)
  })

  it('should call applySnapshot on ROOM_REJOINED event', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const drugGridStore = useDrugGridStore()
    const spy = vi.spyOn(drugGridStore, 'applySnapshot')

    const { connect } = useWebSocket()
    connect()

    const rejoinedCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROOM_REJOINED
    )
    const handler = rejoinedCall[1] as (payload: { gridData: Record<string, string> }) => void

    handler({ gridData: { '0:dajin': '3' } })

    expect(spy).toHaveBeenCalledWith({ '0:dajin': '3' })
  })

  it('should release isSyncing and navigate to /lobby on ERROR_ROOM during sync', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const roomStore = useRoomStore()
    roomStore.setRoom('room-999', [{ userId: 1, username: 'p1', isHost: false, isOnline: true }])
    const drugGridStore = useDrugGridStore()
    // 模拟 isSyncing 状态（rejoin 已发送）
    drugGridStore.isSyncing = true
    drugGridStore.syncBuffer = [{ targetIndex: 0, drugKey: 'dajin', newValue: 5, operatorUsername: 'x' }]

    const { connect } = useWebSocket()
    connect()

    const errorRoomCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ERROR_ROOM
    )
    const handler = errorRoomCall[1] as (data: { message: string }) => void

    handler({ message: '房间已不存在' })

    // 验证死锁防护
    expect(drugGridStore.isSyncing).toBe(false)
    expect(drugGridStore.syncBuffer).toEqual([])
    expect(roomStore.roomId).toBeNull()
    expect(drugGridStore.gridData).toEqual({})
    expect(mockRouterReplace).toHaveBeenCalledWith('/lobby')
    expect(mockToastError).toHaveBeenCalledWith('房间已不存在')
  })

  it('should NOT handle ERROR_ROOM when not syncing', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const drugGridStore = useDrugGridStore()
    // isSyncing is false — 普通的 error:room 不应触发 lobby 导航
    drugGridStore.isSyncing = false

    const { connect } = useWebSocket()
    connect()

    const errorRoomCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ERROR_ROOM
    )
    const handler = errorRoomCall[1] as (data: { message: string }) => void

    handler({ message: '某个普通错误' })

    // 不应导航
    expect(mockRouterReplace).not.toHaveBeenCalledWith('/lobby')
  })

  // ========== Story 6-1 新增：DRUG_CLEARED 监听器测试 ==========

  it('should register DRUG_CLEARED and ROUND_SNAPSHOT listeners', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const { connect } = useWebSocket()
    connect()

    const events = mockSocket.on.mock.calls.map((call: unknown[]) => call[0])
    expect(events).toContain(SOCKET_EVENTS.DRUG_CLEARED)
    expect(events).toContain(SOCKET_EVENTS.ROUND_SNAPSHOT)
  })

  it('should call initGrid, clearLogs, endReset, and toast on DRUG_CLEARED', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const drugGridStore = useDrugGridStore()
    drugGridStore.gridData = { '0:dajin': 3 }
    const initGridSpy = vi.spyOn(drugGridStore, 'initGrid')

    const { connect } = useWebSocket()
    connect()

    const clearedCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.DRUG_CLEARED
    )
    const handler = clearedCall[1] as () => void

    handler()

    expect(initGridSpy).toHaveBeenCalled()
    expect(drugGridStore.gridData).toEqual({})
    expect(mockEndReset).toHaveBeenCalled()
    expect(mockToastSuccess).toHaveBeenCalledWith('新局已开始')
  })

  it('should log ROUND_SNAPSHOT when window.log exists', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const mockLogInfo = vi.fn()
    ;(window as Record<string, unknown>).log = { info: mockLogInfo, warn: vi.fn(), error: vi.fn(), debug: vi.fn(), verbose: vi.fn() }

    const { connect } = useWebSocket()
    connect()

    const snapshotCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROUND_SNAPSHOT
    )
    const handler = snapshotCall[1] as (payload: { gridData: Record<string, string>; targetNames: string[] }) => void

    handler({ gridData: { '0:dajin': '3' }, targetNames: ['一速', '二速', '物理', '法系', '化生'] })

    expect(mockLogInfo).toHaveBeenCalledWith(expect.stringContaining('[ROUND_SNAPSHOT]'))

    // cleanup
    delete (window as Record<string, unknown>).log
  })

  // ========== Story 6-2 新增：ROUND_SNAPSHOT 归档逻辑测试 ==========

  it('should call historyDb.saveRound on non-empty ROUND_SNAPSHOT', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'
    const roomStore = useRoomStore()
    roomStore.setRoom('8866', [{ userId: 1, username: 'p1', isHost: false, isOnline: true }])

    const mockSaveRound = vi.fn().mockResolvedValue({ id: 1 })
    ;(window as Record<string, unknown>).electron = {
      historyDb: { saveRound: mockSaveRound },
      tokenStorage: { save: vi.fn(), load: vi.fn(), clear: vi.fn() },
    }

    const { connect } = useWebSocket()
    connect()

    const snapshotCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROUND_SNAPSHOT
    )
    const handler = snapshotCall[1] as (payload: { gridData: Record<string, string>; targetNames: string[] }) => void

    handler({ gridData: { '0:dajin': '3' }, targetNames: ['一速', '二速'] })

    expect(mockSaveRound).toHaveBeenCalledWith(
      expect.objectContaining({
        roomId: '8866',
        gridData: expect.any(String),
        targetNames: expect.any(String),
        drugNames: expect.any(String),
        timestamp: expect.any(String),
      })
    )
  })

  it('should skip archiving on empty gridData ROUND_SNAPSHOT', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    const mockSaveRound = vi.fn().mockResolvedValue({ id: 1 })
    ;(window as Record<string, unknown>).electron = {
      historyDb: { saveRound: mockSaveRound },
      tokenStorage: { save: vi.fn(), load: vi.fn(), clear: vi.fn() },
    }
    const mockLogInfo = vi.fn()
    ;(window as Record<string, unknown>).log = { info: mockLogInfo, warn: vi.fn(), error: vi.fn(), debug: vi.fn(), verbose: vi.fn() }

    const { connect } = useWebSocket()
    connect()

    const snapshotCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROUND_SNAPSHOT
    )
    const handler = snapshotCall[1] as (payload: { gridData: Record<string, string>; targetNames: string[] }) => void

    handler({ gridData: {}, targetNames: ['一速'] })

    expect(mockSaveRound).not.toHaveBeenCalled()
    expect(mockLogInfo).toHaveBeenCalledWith(expect.stringContaining('空对局'))

    delete (window as Record<string, unknown>).log
  })

  it('should not crash when window.electron is undefined (non-Electron env)', () => {
    const store = useAuthStore()
    store.token = 'test-jwt-token'

    ;(window as Record<string, unknown>).electron = undefined

    const { connect } = useWebSocket()
    connect()

    const snapshotCall = mockSocket.on.mock.calls.find(
      (call: unknown[]) => call[0] === SOCKET_EVENTS.ROUND_SNAPSHOT
    )
    const handler = snapshotCall[1] as (payload: { gridData: Record<string, string>; targetNames: string[] }) => void

    // Should not throw
    expect(() => handler({ gridData: { '0:dajin': '3' }, targetNames: ['一速'] })).not.toThrow()
  })
})
