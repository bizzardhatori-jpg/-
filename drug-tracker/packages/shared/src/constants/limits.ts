// === 房间 ===
export const MAX_ROOM_MEMBERS = 8             // 房间最大人数 (FR-203)
export const ROOM_TTL_SECONDS = 7200          // 房间 TTL: 2小时 (FR-403)
export const ROOM_ID_MIN_LENGTH = 4           // 房号最短位数
export const ROOM_ID_MAX_LENGTH = 6           // 房号最长位数
export const ROOM_PASSWORD_MIN_LENGTH = 4     // 房间密码最短
export const ROOM_PASSWORD_MAX_LENGTH = 8     // 房间密码最长

// === CDK 卡密 ===
export const CDK_MAX_ATTEMPTS = 5             // CDK 每小时最大失败次数 (FR-107)
export const CDK_LOCK_MINUTES = 30            // CDK 锁定时长(分钟) (FR-107)
export const CDK_BATCH_MAX_COUNT = 500        // CDK 批量生成最大数量 (FR-702)

// === 注册 & 认证 ===
export const REGISTER_RATE_LIMIT_PER_DAY = 10 // 每 IP 每天最大注册数 (FR-102)
export const TOKEN_EXPIRY_SECONDS = 86400     // JWT 有效期: 24小时
export const CAPTCHA_TTL_SECONDS = 60         // 验证码有效期: 60秒

// === 异常检测 ===
export const ABNORMAL_IP_SWITCH_COUNT = 10    // 10分钟内 IP 切换阈值 (FR-228)
export const ABNORMAL_IP_SWITCH_WINDOW_MINUTES = 10

// === VIP ===
export const VIP_EXPIRY_WARNING_DAYS = 3      // VIP 到期前 N 天提醒 (FR-227)

// === 并发容量（参考值） ===
export const TARGET_CONCURRENT_ROOMS = 500    // 目标并发房间数
