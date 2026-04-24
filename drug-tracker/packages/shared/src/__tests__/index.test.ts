import { describe, it, expect } from 'vitest'
import {
  // Types (compile-time check via import)
  type ApiResponse,
  type ApiError,
  type PaginatedResponse,
  type User,
  type VipStatus,
  type RoomMeta,
  type RoomMember,
  type DrugConfig,
  type DrugIncrementPayload,
  type DrugTemplate,
  type CdkCode,
  type SocketEventName,
  // Enums
  ErrorCode,
  UserRole,
  CdkStatus,
  CdkTimeType,
  // Constants
  SOCKET_EVENTS,
  MAX_ROOM_MEMBERS,
  ROOM_TTL_SECONDS,
  ROOM_ID_MIN_LENGTH,
  ROOM_ID_MAX_LENGTH,
  ROOM_PASSWORD_MIN_LENGTH,
  ROOM_PASSWORD_MAX_LENGTH,
  CDK_MAX_ATTEMPTS,
  CDK_LOCK_MINUTES,
  REGISTER_RATE_LIMIT_PER_DAY,
  TOKEN_EXPIRY_SECONDS,
  CAPTCHA_TTL_SECONDS,
  ABNORMAL_IP_SWITCH_COUNT,
  ABNORMAL_IP_SWITCH_WINDOW_MINUTES,
  VIP_EXPIRY_WARNING_DAYS,
  TARGET_CONCURRENT_ROOMS,
  // Utils
  isValidRoomId,
  isValidRoomPassword,
} from '../index'

// ============================================================
// Task 1: API 响应类型 (AC-1)
// ============================================================
describe('API Response Types', () => {
  it('ApiResponse should have code 200 and data field', () => {
    const response: ApiResponse<string> = { code: 200, data: 'test' }
    expect(response.code).toBe(200)
    expect(response.data).toBe('test')
  })

  it('ApiError should have code, error, and message fields', () => {
    const error: ApiError = { code: 400, error: 'VALIDATION_ERROR', message: '参数错误' }
    expect(error.code).toBe(400)
    expect(error.error).toBe('VALIDATION_ERROR')
    expect(error.message).toBe('参数错误')
  })

  it('PaginatedResponse should have items, total, page, pageSize', () => {
    const response: PaginatedResponse<{ id: number }> = {
      code: 200,
      data: { items: [{ id: 1 }], total: 1, page: 1, pageSize: 10 },
    }
    expect(response.code).toBe(200)
    expect(response.data.items).toHaveLength(1)
    expect(response.data.total).toBe(1)
    expect(response.data.page).toBe(1)
    expect(response.data.pageSize).toBe(10)
  })
})

// ============================================================
// Task 2: ErrorCode 枚举 (AC-2)
// ============================================================
describe('ErrorCode Enum', () => {
  it('should contain authentication error codes', () => {
    expect(ErrorCode.UNAUTHORIZED).toBe('UNAUTHORIZED')
    expect(ErrorCode.TOKEN_EXPIRED).toBe('TOKEN_EXPIRED')
    expect(ErrorCode.INVALID_CREDENTIALS).toBe('INVALID_CREDENTIALS')
    expect(ErrorCode.DUPLICATE_SESSION).toBe('DUPLICATE_SESSION')
    expect(ErrorCode.USER_BLOCKED).toBe('USER_BLOCKED')
  })

  it('should contain registration error codes', () => {
    expect(ErrorCode.CAPTCHA_INVALID).toBe('CAPTCHA_INVALID')
    expect(ErrorCode.CAPTCHA_EXPIRED).toBe('CAPTCHA_EXPIRED')
    expect(ErrorCode.USERNAME_EXISTS).toBe('USERNAME_EXISTS')
    expect(ErrorCode.REGISTER_RATE_LIMIT).toBe('REGISTER_RATE_LIMIT')
  })

  it('should contain CDK error codes', () => {
    expect(ErrorCode.CDK_INVALID).toBe('CDK_INVALID')
    expect(ErrorCode.CDK_USED).toBe('CDK_USED')
    expect(ErrorCode.CDK_LOCKED).toBe('CDK_LOCKED')
    expect(ErrorCode.CDK_RATE_LIMIT).toBe('CDK_RATE_LIMIT')
  })

  it('should contain room error codes', () => {
    expect(ErrorCode.ROOM_NOT_FOUND).toBe('ROOM_NOT_FOUND')
    expect(ErrorCode.ROOM_FULL).toBe('ROOM_FULL')
    expect(ErrorCode.ROOM_PASSWORD_INVALID).toBe('ROOM_PASSWORD_INVALID')
    expect(ErrorCode.ROOM_DISSOLVED).toBe('ROOM_DISSOLVED')
  })

  it('should contain permission error codes', () => {
    expect(ErrorCode.NOT_HOST).toBe('NOT_HOST')
    expect(ErrorCode.NOT_ADMIN).toBe('NOT_ADMIN')
    expect(ErrorCode.VIP_REQUIRED).toBe('VIP_REQUIRED')
    expect(ErrorCode.INSUFFICIENT_PERMISSION).toBe('INSUFFICIENT_PERMISSION')
  })

  it('should contain generic error codes', () => {
    expect(ErrorCode.VALIDATION_ERROR).toBe('VALIDATION_ERROR')
    expect(ErrorCode.INTERNAL_ERROR).toBe('INTERNAL_ERROR')
    expect(ErrorCode.VERSION_MISMATCH).toBe('VERSION_MISMATCH')
  })
})

// ============================================================
// Task 3: SOCKET_EVENTS 常量 (AC-3)
// ============================================================
describe('SOCKET_EVENTS', () => {
  it('should contain client-to-server command events (verb:noun)', () => {
    expect(SOCKET_EVENTS.DRUG_INCREMENT).toBe('drug:increment')
    expect(SOCKET_EVENTS.DRUG_DECREMENT).toBe('drug:decrement')
    expect(SOCKET_EVENTS.ROOM_JOIN).toBe('room:join')
    expect(SOCKET_EVENTS.ROOM_LEAVE).toBe('room:leave')
    expect(SOCKET_EVENTS.MEMBER_KICK).toBe('member:kick')
    expect(SOCKET_EVENTS.MEMBER_RENAME).toBe('member:rename')
    expect(SOCKET_EVENTS.ROUND_RESET).toBe('round:reset')
  })

  it('should contain server-to-client notification events (noun:verb-past)', () => {
    expect(SOCKET_EVENTS.DRUG_UPDATED).toBe('drug:updated')
    expect(SOCKET_EVENTS.DRUG_CLEARED).toBe('drug:cleared')
    expect(SOCKET_EVENTS.ROOM_JOINED).toBe('room:joined')
    expect(SOCKET_EVENTS.ROOM_DISSOLVED).toBe('room:dissolved')
    expect(SOCKET_EVENTS.MEMBER_KICKED).toBe('member:kicked')
    expect(SOCKET_EVENTS.CONFIG_UPDATED).toBe('config:updated')
  })

  it('should contain error events (error:noun)', () => {
    expect(SOCKET_EVENTS.ERROR_AUTH).toBe('error:auth')
    expect(SOCKET_EVENTS.ERROR_ROOM).toBe('error:room')
    expect(SOCKET_EVENTS.ERROR_DRUG).toBe('error:drug')
  })

  it('should contain AUTH_FORCE_LOGOUT special event', () => {
    expect(SOCKET_EVENTS.AUTH_FORCE_LOGOUT).toBe('auth:force-logout')
  })

  it('SocketEventName should be a literal union type (compile-time check)', () => {
    const eventName: SocketEventName = 'drug:increment'
    expect(eventName).toBe('drug:increment')
  })
})

// ============================================================
// Task 4: 业务常量 (AC-4)
// ============================================================
describe('Business Constants', () => {
  it('should define room constants', () => {
    expect(MAX_ROOM_MEMBERS).toBe(8)
    expect(ROOM_TTL_SECONDS).toBe(7200)
    expect(ROOM_ID_MIN_LENGTH).toBe(4)
    expect(ROOM_ID_MAX_LENGTH).toBe(6)
    expect(ROOM_PASSWORD_MIN_LENGTH).toBe(4)
    expect(ROOM_PASSWORD_MAX_LENGTH).toBe(8)
  })

  it('should define CDK constants', () => {
    expect(CDK_MAX_ATTEMPTS).toBe(5)
    expect(CDK_LOCK_MINUTES).toBe(30)
  })

  it('should define registration and auth constants', () => {
    expect(REGISTER_RATE_LIMIT_PER_DAY).toBe(10)
    expect(TOKEN_EXPIRY_SECONDS).toBe(86400)
    expect(CAPTCHA_TTL_SECONDS).toBe(60)
  })

  it('should define anomaly detection constants', () => {
    expect(ABNORMAL_IP_SWITCH_COUNT).toBe(10)
    expect(ABNORMAL_IP_SWITCH_WINDOW_MINUTES).toBe(10)
  })

  it('should define VIP constants', () => {
    expect(VIP_EXPIRY_WARNING_DAYS).toBe(3)
  })

  it('should define capacity constants', () => {
    expect(TARGET_CONCURRENT_ROOMS).toBe(500)
  })
})

// ============================================================
// Task 5: 业务类型骨架 (AC-5)
// ============================================================
describe('Business Type Skeletons', () => {
  it('UserRole enum should have USER, VIP, ADMIN', () => {
    expect(UserRole.USER).toBe('user')
    expect(UserRole.VIP).toBe('vip')
    expect(UserRole.ADMIN).toBe('admin')
  })

  it('User interface should be constructible with required fields', () => {
    const user: User = {
      userId: 1,
      username: 'test',
      role: UserRole.USER,
      vipStatus: { isVip: false, expireAt: null },
      createdAt: '2026-01-01T00:00:00Z',
    }
    expect(user.userId).toBe(1)
    expect(user.vipStatus.isVip).toBe(false)
    expect(user.vipStatus.expireAt).toBeNull()
  })

  it('VipStatus should support non-VIP state', () => {
    const status: VipStatus = { isVip: false, expireAt: null }
    expect(status.isVip).toBe(false)
    expect(status.expireAt).toBeNull()
  })

  it('VipStatus should support VIP state with expiry', () => {
    const status: VipStatus = { isVip: true, expireAt: '2026-12-31T23:59:59Z' }
    expect(status.isVip).toBe(true)
    expect(status.expireAt).toBe('2026-12-31T23:59:59Z')
  })

  it('RoomMeta interface should be constructible', () => {
    const room: RoomMeta = {
      roomId: '1234',
      hostId: 1,
      hasPassword: true,
      memberCount: 3,
      createdAt: '2026-01-01T00:00:00Z',
    }
    expect(room.roomId).toBe('1234')
    expect(room.hasPassword).toBe(true)
  })

  it('RoomMember interface should be constructible', () => {
    const member: RoomMember = {
      userId: 1,
      username: 'player1',
      isHost: true,
      isOnline: true,
    }
    expect(member.isHost).toBe(true)
    expect(member.isOnline).toBe(true)
  })

  it('DrugConfig interface should be constructible', () => {
    const drug: DrugConfig = { key: 'drug_01', name: '药品A', category: 'cat1', sortOrder: 1 }
    expect(drug.key).toBe('drug_01')
  })

  it('DrugIncrementPayload should accept delta 1 or -1', () => {
    const payload: DrugIncrementPayload = { targetIndex: 0, drugKey: 'drug_01', delta: 1 }
    expect(payload.delta).toBe(1)

    const payloadDec: DrugIncrementPayload = { targetIndex: 0, drugKey: 'drug_01', delta: -1 }
    expect(payloadDec.delta).toBe(-1)
  })

  it('DrugTemplate interface should be constructible', () => {
    const template: DrugTemplate = { drugs: ['drug_01'], targets: ['目标1'] }
    expect(template.drugs).toHaveLength(1)
    expect(template.templateId).toBeUndefined()
  })

  it('CdkTimeType enum should have day types', () => {
    expect(CdkTimeType.DAY_1).toBe('day_1')
    expect(CdkTimeType.DAY_30).toBe('day_30')
    expect(CdkTimeType.DAY_90).toBe('day_90')
  })

  it('CdkStatus enum should have UNUSED, USED, REVOKED', () => {
    expect(CdkStatus.UNUSED).toBe('unused')
    expect(CdkStatus.USED).toBe('used')
    expect(CdkStatus.REVOKED).toBe('revoked')
  })

  it('CdkCode interface should be constructible', () => {
    const cdk: CdkCode = {
      code: 'ABC-123',
      status: CdkStatus.UNUSED,
      timeType: CdkTimeType.DAY_30,
      activatedBy: null,
      activatedAt: null,
    }
    expect(cdk.status).toBe('unused')
    expect(cdk.timeType).toBe('day_30')
  })
})

// ============================================================
// Task 6: 共享校验工具
// ============================================================
describe('Validators', () => {
  describe('isValidRoomId', () => {
    it('should accept 4-digit room IDs', () => {
      expect(isValidRoomId('1234')).toBe(true)
    })

    it('should accept 5-digit room IDs', () => {
      expect(isValidRoomId('12345')).toBe(true)
    })

    it('should accept 6-digit room IDs', () => {
      expect(isValidRoomId('123456')).toBe(true)
    })

    it('should reject 3-digit room IDs (too short)', () => {
      expect(isValidRoomId('123')).toBe(false)
    })

    it('should reject 7-digit room IDs (too long)', () => {
      expect(isValidRoomId('1234567')).toBe(false)
    })

    it('should reject non-numeric room IDs', () => {
      expect(isValidRoomId('abcd')).toBe(false)
      expect(isValidRoomId('12ab')).toBe(false)
    })

    it('should reject empty string', () => {
      expect(isValidRoomId('')).toBe(false)
    })
  })

  describe('isValidRoomPassword', () => {
    it('should accept 4-digit passwords', () => {
      expect(isValidRoomPassword('1234')).toBe(true)
    })

    it('should accept 8-digit passwords', () => {
      expect(isValidRoomPassword('12345678')).toBe(true)
    })

    it('should reject 3-digit passwords (too short)', () => {
      expect(isValidRoomPassword('123')).toBe(false)
    })

    it('should reject 9-digit passwords (too long)', () => {
      expect(isValidRoomPassword('123456789')).toBe(false)
    })

    it('should reject non-numeric passwords', () => {
      expect(isValidRoomPassword('abcd')).toBe(false)
      expect(isValidRoomPassword('12ab')).toBe(false)
    })

    it('should reject empty string', () => {
      expect(isValidRoomPassword('')).toBe(false)
    })
  })
})
