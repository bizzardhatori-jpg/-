export enum ErrorCode {
  // === 认证 & 授权 ===
  UNAUTHORIZED = 'UNAUTHORIZED',               // 未登录/Token 缺失
  TOKEN_EXPIRED = 'TOKEN_EXPIRED',             // Token 过期
  INVALID_CREDENTIALS = 'INVALID_CREDENTIALS', // 用户名或密码错误
  DUPLICATE_SESSION = 'DUPLICATE_SESSION',     // 账号在其他设备登录
  USER_BLOCKED = 'USER_BLOCKED',               // 用户已封停

  // === 注册 ===
  CAPTCHA_INVALID = 'CAPTCHA_INVALID',         // 验证码错误
  CAPTCHA_EXPIRED = 'CAPTCHA_EXPIRED',         // 验证码过期
  USERNAME_EXISTS = 'USERNAME_EXISTS',          // 用户名已存在
  REGISTER_RATE_LIMIT = 'REGISTER_RATE_LIMIT', // 注册频率限制 (10次/IP/天)

  // === CDK 卡密 ===
  CDK_INVALID = 'CDK_INVALID',                 // 卡密不存在或已作废
  CDK_USED = 'CDK_USED',                       // 卡密已被使用
  CDK_LOCKED = 'CDK_LOCKED',                   // 卡密激活锁定 (5次失败/小时)
  CDK_RATE_LIMIT = 'CDK_RATE_LIMIT',           // 卡密激活频率限制

  // === 房间 ===
  ROOM_NOT_FOUND = 'ROOM_NOT_FOUND',           // 房间不存在
  ROOM_FULL = 'ROOM_FULL',                     // 房间已满 (8人上限)
  ROOM_PASSWORD_INVALID = 'ROOM_PASSWORD_INVALID', // 房间密码错误
  ROOM_DISSOLVED = 'ROOM_DISSOLVED',           // 房间已解散
  ROOM_EXISTS = 'ROOM_EXISTS',                 // 用户已在其他活跃房间中
  BANNED_FROM_ROOM = 'BANNED_FROM_ROOM',       // 已被踢出，本局禁止重入

  // === 权限 ===
  NOT_HOST = 'NOT_HOST',                       // 非房主，无权操作
  NOT_ADMIN = 'NOT_ADMIN',                     // 非管理员
  VIP_REQUIRED = 'VIP_REQUIRED',               // 需要 VIP 权限
  INSUFFICIENT_PERMISSION = 'INSUFFICIENT_PERMISSION', // 权限不足

  // === 通用 ===
  VALIDATION_ERROR = 'VALIDATION_ERROR',       // 参数校验失败
  INTERNAL_ERROR = 'INTERNAL_ERROR',           // 服务器内部错误
  VERSION_MISMATCH = 'VERSION_MISMATCH',       // 客户端版本不兼容

  // === 药品字典 ===
  DRUG_KEY_EXISTS = 'DRUG_KEY_EXISTS',         // 药品 key 已存在
  DRUG_NOT_FOUND = 'DRUG_NOT_FOUND',           // 药品不存在
}
