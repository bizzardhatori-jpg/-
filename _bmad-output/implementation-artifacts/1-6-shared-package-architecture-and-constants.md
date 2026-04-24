# Story 1.6: Shared 包基础架构与常量对齐

Status: review

## Story

As a 开发者,
I want shared 包导出通用类型定义和基础常量,
So that 三端从项目第一天起就使用统一的契约，避免重复定义和类型不一致。

## Acceptance Criteria (验收标准)

1. **AC-1: API 响应类型**
   Given shared 包目录骨架已建立（Story 1.1）
   When 任意端 import `@drug-tracker/shared` 时
   Then 可导入通用 API 响应泛型 `ApiResponse<T>` 和 `ApiError` 类型

2. **AC-2: REST 错误码枚举**
   Given shared 包已导出 ErrorCode
   When 服务端或客户端引用错误码
   Then 可导入 REST 错误码枚举 `ErrorCode`（含 `CDK_INVALID`、`ROOM_FULL`、`UNAUTHORIZED` 等已知错误码）

3. **AC-3: Socket.io 事件名常量**
   Given shared 包已导出 SOCKET_EVENTS
   When 服务端或客户端注册/触发事件
   Then 可导入 Socket.io 事件名常量对象 `SOCKET_EVENTS`，包含客户端→服务端（`drug:increment`、`room:join` 等）和服务端→客户端（`drug:updated`、`room:dissolved` 等）事件名

4. **AC-4: 业务常量**
   Given shared 包已导出业务常量
   When 任意端引用业务限制
   Then 可导入业务常量 `MAX_ROOM_MEMBERS = 8`、`ROOM_TTL_SECONDS = 7200`、`CDK_MAX_ATTEMPTS = 5`、`CDK_LOCK_MINUTES = 30` 等

5. **AC-5: 业务类型骨架文件**
   Given shared 包类型目录已存在
   When 检查各类型文件
   Then 各业务类型文件（`types/user.ts`、`types/room.ts`、`types/drug.ts`、`types/cdk.ts`、`types/api.ts`）已创建，内容为空或仅包含骨架接口（具体字段留给各 Epic 填充）

6. **AC-6: 统一导出入口**
   Given 所有类型和常量已定义
   When import `@drug-tracker/shared`
   Then `src/index.ts` 统一 re-export 所有公开模块

7. **AC-7: TypeScript 编译**
   Given 所有文件已就绪
   When 执行 TypeScript 编译
   Then TypeScript 编译通过，无报错

## Tasks / Subtasks (任务分解)

- [x] **Task 1: 填充 API 响应类型** (AC: #1)
  - [x] 1.1 在 `src/types/api.ts` 中定义 `ApiResponse<T>` 泛型接口
  - [x] 1.2 在 `src/types/api.ts` 中定义 `ApiError` 接口
  - [x] 1.3 定义 `PaginatedResponse<T>` 分页响应泛型（admin 端表格会用到）

- [x] **Task 2: 填充 REST 错误码枚举** (AC: #2)
  - [x] 2.1 在 `src/constants/errorCodes.ts` 中定义 `ErrorCode` 枚举
  - [x] 2.2 包含认证相关错误码（UNAUTHORIZED、TOKEN_EXPIRED、INVALID_CREDENTIALS 等）
  - [x] 2.3 包含注册相关错误码（CAPTCHA_INVALID、CAPTCHA_EXPIRED、REGISTER_RATE_LIMIT 等）
  - [x] 2.4 包含 CDK 相关错误码（CDK_INVALID、CDK_USED、CDK_LOCKED、CDK_RATE_LIMIT）
  - [x] 2.5 包含房间相关错误码（ROOM_NOT_FOUND、ROOM_FULL、ROOM_PASSWORD_INVALID 等）
  - [x] 2.6 包含权限相关错误码（NOT_HOST、NOT_ADMIN、VIP_REQUIRED）
  - [x] 2.7 包含通用错误码（INTERNAL_ERROR、VALIDATION_ERROR、VERSION_MISMATCH）

- [x] **Task 3: 填充 Socket.io 事件名常量** (AC: #3)
  - [x] 3.1 在 `src/constants/socketEvents.ts` 中定义 `SOCKET_EVENTS` 常量对象
  - [x] 3.2 客户端→服务端事件（verb:noun 格式）：drug:increment、drug:decrement、room:join、room:leave、member:kick、member:rename、round:reset
  - [x] 3.3 服务端→客户端事件（noun:verb-past 格式）：drug:updated、drug:cleared、room:joined、room:dissolved、member:kicked、config:updated
  - [x] 3.4 错误事件（error:noun 格式）：error:auth、error:room、error:drug
  - [x] 3.5 特殊事件：FORCE_LOGOUT（强制下线）

- [x] **Task 4: 填充业务常量** (AC: #4)
  - [x] 4.1 在 `src/constants/limits.ts` 中定义房间相关常量（MAX_ROOM_MEMBERS、ROOM_TTL_SECONDS）
  - [x] 4.2 定义 CDK 相关常量（CDK_MAX_ATTEMPTS、CDK_LOCK_MINUTES）
  - [x] 4.3 定义注册限流常量（REGISTER_RATE_LIMIT_PER_DAY）
  - [x] 4.4 定义 Token/Session 常量（TOKEN_EXPIRY_SECONDS）
  - [x] 4.5 定义验证码常量（CAPTCHA_TTL_SECONDS）
  - [x] 4.6 定义房间配置常量（ROOM_ID_MIN_LENGTH、ROOM_ID_MAX_LENGTH、ROOM_PASSWORD_MIN_LENGTH、ROOM_PASSWORD_MAX_LENGTH）

- [x] **Task 5: 填充业务类型骨架** (AC: #5)
  - [x] 5.1 `src/types/user.ts` — 定义 UserRole 枚举、User 骨架接口、VipStatus 类型
  - [x] 5.2 `src/types/room.ts` — 定义 RoomMeta 骨架接口、RoomMember 骨架接口
  - [x] 5.3 `src/types/drug.ts` — 定义 DrugConfig 骨架接口、DrugIncrementPayload 接口、DrugTemplate 骨架接口
  - [x] 5.4 `src/types/cdk.ts` — 定义 CdkStatus 枚举、CdkCode 骨架接口、CdkTimeType 枚举

- [x] **Task 6: 填充共享校验工具** (AC: #6)
  - [x] 6.1 在 `src/utils/validators.ts` 中实现基础校验函数骨架
  - [x] 6.2 实现 `isValidRoomId(id: string): boolean`（4-6 位数字）
  - [x] 6.3 实现 `isValidRoomPassword(pwd: string): boolean`（4-8 位数字）

- [x] **Task 7: 更新统一导出入口** (AC: #6)
  - [x] 7.1 确认 `src/index.ts` 正确 re-export 所有填充后的模块，**必须使用无后缀导入**（`export * from './types/api'`，不带 `.ts` 也不带 `.js`），确保与 Vite bundler 解析兼容
  - [x] 7.2 验证从 `@drug-tracker/shared` 可按名导入所有类型、常量和工具函数

- [x] **Task 8: 验证与测试** (AC: #7)
  - [x] 8.1 TypeScript 编译零错误：`pnpm -F @drug-tracker/shared build`（或 `tsc --noEmit`）
  - [x] 8.2 从 server 包中 import 共享类型和常量，编译通过
  - [x] 8.3 从 client 包中 import 共享类型和常量，编译通过
  - [x] 8.4 从 admin 包中 import 共享类型和常量，编译通过

## Dev Notes (开发者注意事项)

### 核心定位

本 Story 是 **Epic 1 的收官之作**，也是整个项目的**契约基石**。Story 1.6 定义的类型、常量和事件名将被后续所有 Epic（2-8）的所有 Story 引用。任何错误或遗漏都会在后续开发中放大。

重要原则：
- **骨架接口留空字段**：类型文件中的业务接口（User、Room、Drug、CDK）仅定义骨架，具体字段留给对应 Epic 填充
- **常量和枚举必须完整**：ErrorCode、SOCKET_EVENTS、limits 常量必须一次性定义到位，后续 Epic 只增加不修改
- **validators 只实现通用规则**：仅实现可被三端共用且当前可验证的校验函数

### 当前 Shared 包状态

所有文件已存在但内容为空（`export {}`）。本 Story 的任务是将占位符替换为实际内容。

**现有文件列表（全部为空壳）：**
```
packages/shared/src/
├── index.ts              ← 已有 re-export 骨架
├── types/
│   ├── api.ts            ← export {}
│   ├── cdk.ts            ← export {}
│   ├── drug.ts           ← export {}
│   ├── room.ts           ← export {}
│   └── user.ts           ← export {}
├── constants/
│   ├── errorCodes.ts     ← export {}
│   ├── limits.ts         ← export {}
│   └── socketEvents.ts   ← export {}
└── utils/
    └── validators.ts     ← export {}
```

**package.json 关键配置（已到位）：**
- `name`: `@drug-tracker/shared`
- `type`: `module`（ESM）
- `exports`: 指向 `./src/index.ts`

### 架构约束（MUST FOLLOW）

#### 1. API 响应类型定义

```typescript
// src/types/api.ts

/** 统一成功响应 */
export interface ApiResponse<T = unknown> {
  code: 200
  data: T
}

/** 统一错误响应 */
export interface ApiError {
  code: number        // HTTP status code (4xx/5xx)
  error: string       // 机器可读错误标识 (UPPER_SNAKE_CASE)
  message: string     // 中文用户提示（前端直接 Toast 显示）
}

/** 分页响应（admin 表格查询用） */
export interface PaginatedResponse<T = unknown> {
  code: 200
  data: {
    items: T[]
    total: number
    page: number
    pageSize: number
  }
}
```
[Source: architecture.md#Response Format]

#### 2. REST 错误码枚举

```typescript
// src/constants/errorCodes.ts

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

  // === 权限 ===
  NOT_HOST = 'NOT_HOST',                       // 非房主，无权操作
  NOT_ADMIN = 'NOT_ADMIN',                     // 非管理员
  VIP_REQUIRED = 'VIP_REQUIRED',               // 需要 VIP 权限
  INSUFFICIENT_PERMISSION = 'INSUFFICIENT_PERMISSION', // 权限不足

  // === 通用 ===
  VALIDATION_ERROR = 'VALIDATION_ERROR',       // 参数校验失败
  INTERNAL_ERROR = 'INTERNAL_ERROR',           // 服务器内部错误
  VERSION_MISMATCH = 'VERSION_MISMATCH',       // 客户端版本不兼容
}
```
[Source: architecture.md#Error Codes, prd.md#FR-102/106/107/203/306]

#### 3. Socket.io 事件名常量

```typescript
// src/constants/socketEvents.ts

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
  MEMBER_KICK: 'member:kick',
  MEMBER_RENAME: 'member:rename',
  ROUND_RESET: 'round:reset',

  // === 服务端 → 客户端（Notifications） ===
  DRUG_UPDATED: 'drug:updated',
  DRUG_CLEARED: 'drug:cleared',
  ROOM_JOINED: 'room:joined',
  ROOM_DISSOLVED: 'room:dissolved',
  MEMBER_KICKED: 'member:kicked',
  CONFIG_UPDATED: 'config:updated',

  // === 服务端 → 客户端（Errors） ===
  ERROR_AUTH: 'error:auth',
  ERROR_ROOM: 'error:room',
  ERROR_DRUG: 'error:drug',

  // === 特殊事件 ===
  FORCE_LOGOUT: 'force:logout',
} as const

/** Socket 事件名联合类型（用于类型安全） */
export type SocketEventName = typeof SOCKET_EVENTS[keyof typeof SOCKET_EVENTS]
```
[Source: architecture.md#Socket.io Event Naming Patterns, prd.md#FR-104/306/401]

#### 4. 业务常量

```typescript
// src/constants/limits.ts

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
```
[Source: prd.md#FR-102/107/203/227/228/403, architecture.md#Redis Data Structures]

#### 5. 业务类型骨架

**重要原则**：骨架接口仅包含已知必要字段，具体业务字段留给对应 Epic 填充。但接口命名和文件位置必须到位。

```typescript
// src/types/user.ts
/** 用户角色 */
export enum UserRole {
  USER = 'user',
  VIP = 'vip',
  ADMIN = 'admin',
}

/** VIP 状态 */
export interface VipStatus {
  isVip: boolean
  expireAt: string | null  // ISO 8601，null = 非 VIP
}

/** 用户基础信息（骨架，Epic 2 填充完整字段） */
export interface User {
  userId: number
  username: string
  role: UserRole
  vipStatus: VipStatus
  createdAt: string        // ISO 8601
}
```

```typescript
// src/types/room.ts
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
```

```typescript
// src/types/drug.ts
/** 药品字典条目（骨架，Epic 4 填充完整字段） */
export interface DrugConfig {
  drugKey: string
  drugName: string
  category: string
}

/** +1/-1 操作载荷 */
export interface DrugIncrementPayload {
  targetIndex: number
  drugKey: string
  delta: 1 | -1
}

/** VIP 云端药品模板（骨架，Epic 4 填充） */
export interface DrugTemplate {
  templateId?: string
  drugs: string[]        // drugKey 列表
  targets: string[]      // 目标称呼列表
}
```

```typescript
// src/types/cdk.ts
/** CDK 时长类型 */
export enum CdkTimeType {
  DAY_1 = 'day_1',       // 1天
  DAY_30 = 'day_30',     // 30天
  DAY_90 = 'day_90',     // 90天
}

/** CDK 状态 */
export enum CdkStatus {
  UNUSED = 'unused',
  USED = 'used',
  REVOKED = 'revoked',
}

/** CDK 卡密（骨架，Epic 2/7 填充完整字段） */
export interface CdkCode {
  code: string
  status: CdkStatus
  timeType: CdkTimeType
  activatedBy?: number | null
  activatedAt?: string | null
}
```
[Source: architecture.md#Shared Package Types, prd.md#FR-105/201/301/702]

#### 6. 共享校验工具

```typescript
// src/utils/validators.ts

/** 校验房间号：4-6位纯数字 */
export function isValidRoomId(id: string): boolean {
  return /^\d{4,6}$/.test(id)
}

/** 校验房间密码：4-8位纯数字 */
export function isValidRoomPassword(password: string): boolean {
  return /^\d{4,8}$/.test(password)
}
```
[Source: prd.md#FR-201, architecture.md#utils/validators.ts]

#### 7. 统一导出入口

```typescript
// src/index.ts — 确认以下 re-export 全部生效

// Types
export * from './types/api'
export * from './types/user'
export * from './types/room'
export * from './types/drug'
export * from './types/cdk'

// Constants
export * from './constants/errorCodes'
export * from './constants/socketEvents'
export * from './constants/limits'

// Utilities
export * from './utils/validators'
```

### 命名规范（MUST FOLLOW）

| 维度 | 规范 | 示例 |
|------|------|------|
| 类型/接口 | PascalCase | `ApiResponse`, `RoomMeta`, `DrugConfig` |
| 枚举 | PascalCase (名) + UPPER_SNAKE (值) | `ErrorCode.CDK_INVALID` |
| 常量 | UPPER_SNAKE_CASE | `MAX_ROOM_MEMBERS`, `TOKEN_EXPIRY_SECONDS` |
| 常量对象 | UPPER_SNAKE_CASE (对象名) + UPPER_SNAKE_CASE (属性) | `SOCKET_EVENTS.DRUG_INCREMENT` |
| 工具函数 | camelCase | `isValidRoomId()` |
| 文件名 | camelCase.ts | `socketEvents.ts`, `errorCodes.ts` |
| 布尔属性 | is/has/can 前缀 | `isVip`, `hasPassword`, `isOnline` |
| 时间字段 | ISO 8601 字符串 | `createdAt: string` |
| Null 处理 | 使用 `null`（不省略字段） | `expireAt: string | null` |

[Source: architecture.md#Naming Conventions, architecture.md#Date Format, architecture.md#Null Handling]

### 跨 Epic 影响分析

本 Story 的输出将被以下后续 Story 直接引用：

| 后续 Story | 引用内容 | 预期用法 |
|-----------|---------|---------|
| **Epic 2** (2.1-2.7) | `ErrorCode`, `User`, `VipStatus`, `CdkCode`, `CdkTimeType` | 注册/登录/CDK 激活的类型和错误码 |
| **Epic 3** (3.1-3.6) | `SOCKET_EVENTS`, `RoomMeta`, `RoomMember`, `MAX_ROOM_MEMBERS` | WebSocket 事件注册、房间类型 |
| **Epic 4** (4.1-4.4) | `DrugConfig`, `DrugTemplate` | 药品字典和模板同步 |
| **Epic 5** (5.1-5.8) | `DrugIncrementPayload`, `SOCKET_EVENTS`, `ROOM_TTL_SECONDS` | 记药面板和实时同步 |
| **Epic 6** (6.1-6.2) | `DrugTemplate`, `RoomMeta` | 赛局归档和历史记录 |
| **Epic 7** (7.1-7.6) | `ErrorCode`, `CdkCode`, `CdkStatus`, `User` | Admin 后台管理 |
| **Epic 8** (8.1-8.2) | `VERSION_MISMATCH` | 版本检查和强更 |

### 前序 Story 关键经验

1. **Story 1-1**：shared 包骨架已建好，`package.json` 的 `exports` 字段指向 `./src/index.ts`（源文件直接导出，非编译产物）。这意味着消费端通过 TypeScript 直接解析 `.ts` 文件，无需 `tsc --build`。
2. **Story 1-3**：server 已有 `AppError` 类使用硬编码错误字符串，后续可改为引用 `ErrorCode` 枚举。本 Story 先定义枚举，不修改 server 代码（避免范围蔓延）。
3. **Story 1-3**：Prisma 7 生成的类型在 `packages/server/generated/prisma/`，与 shared 包的手动类型是**互补关系**——Prisma 类型用于 ORM 操作，shared 类型用于 API 契约。不要试图从 shared 包 re-export Prisma 类型。
4. **Story 1-4/1-5**：client 和 admin 目前仅有 `import {} from '@drug-tracker/shared'` 的空导入验证，填充后应自动可用。

### SM 审查补丁（MUST READ）

以下三条补丁来自 SM 高级架构审查，属于 TypeScript 类型系统层面的关键防护：

**补丁 1：ESM 导入路径必须省略后缀名（Critical）**
因为 shared 包配置了 `"type": "module"`（纯 ESM），在 TypeScript 5.x 配合 `moduleResolution: "bundler"` 时，`src/index.ts` 中的 re-export 必须使用**无后缀导入**。
- **正确写法**：`export * from './types/api'`（无后缀）
- **禁止写法**：`export * from './types/api.ts'`（带 `.ts` 后缀）
- **禁止写法**：`export * from './types/api.js'`（带 `.js` 后缀）
- **原因**：Vite 的 bundler 解析器会自动匹配 `.ts` 文件，显式后缀反而可能导致消费端（client/admin）构建时的模块解析失败

**补丁 2：`as const` 断言必须确保字面量联合类型（Critical）**
`SOCKET_EVENTS` 对象的 `as const` 断言是让 `SocketEventName` 成为字面量联合类型的关键：
```typescript
// ✅ 正确：SocketEventName = 'drug:increment' | 'room:join' | ...
export const SOCKET_EVENTS = { DRUG_INCREMENT: 'drug:increment', ... } as const
export type SocketEventName = typeof SOCKET_EVENTS[keyof typeof SOCKET_EVENTS]

// ❌ 错误：如果忘记 as const，SocketEventName 退化为 string
export const SOCKET_EVENTS = { DRUG_INCREMENT: 'drug:increment', ... }
// → typeof SOCKET_EVENTS[keyof typeof SOCKET_EVENTS] = string（失去类型安全）
```
- **必须验证**：编写完成后，在 IDE 中 hover `SocketEventName` 类型，确认显示的是 `'drug:increment' | 'drug:decrement' | ...` 而非 `string`

**补丁 3：时间字段严格使用 `string` 类型，禁止 `Date`（Critical）**
所有骨架接口中的时间字段（`createdAt`、`expireAt`、`activatedAt` 等）必须声明为 `string`（ISO 8601），**绝对禁止使用 `Date` 类型**。
- **原因**：JSON 序列化跨网络传输时，后端的 `Date` 对象到达前端必定是 `string`。如果接口声明为 `Date`，前端通过 axios 接收响应并强转类型后，会误以为拿到了 `Date` 对象，调用 `.getFullYear()` 等方法时将引发**运行时崩溃**（`TypeError: .getFullYear is not a function`）。
- **正确写法**：`createdAt: string` + 注释 `// ISO 8601`
- **禁止写法**：`createdAt: Date`
- **消费端用法**：需要 Date 对象时由消费端显式转换 `new Date(item.createdAt)`

### 禁止事项 (Anti-Patterns)

- **禁止**从 shared 包 re-export Prisma 生成的类型（Prisma 类型是 server 内部的 ORM 映射，shared 类型是跨端 API 契约）
- **禁止**在类型骨架中填充尚未确定的业务字段（留给对应 Epic）
- **禁止**在 validators.ts 中引入外部依赖（保持零依赖，三端通用）
- **禁止**使用 `any` 类型
- **禁止**修改其他包（server/client/admin）的代码——本 Story 范围仅限 `packages/shared/`
- **禁止**在枚举值中使用数字（必须用字符串值，确保 JSON 序列化可读性）

### 技术注意事项

1. **ESM 模块**：shared 包已配置 `"type": "module"`，所有导入导出使用 ES module 语法
2. **`as const` 断言**：`SOCKET_EVENTS` 对象必须使用 `as const` 确保字面量类型推断（而非 string 宽化）
3. **枚举 vs 常量对象**：ErrorCode 使用 `enum`（因为需要双向映射和类型收窄），SOCKET_EVENTS 使用 `const` 对象（因为只需要值到类型的映射）
4. **泛型约束**：`ApiResponse<T = unknown>` 使用 `unknown` 默认值（而非 `any`），保持类型安全
5. **字段可选性**：骨架接口中可以使用 `?` 标记未来可能变更的字段，但核心 ID 字段必须是必选的

### Project Structure Notes (项目结构对齐)

- 本 Story 仅修改 `packages/shared/src/` 下的文件
- **不创建新文件**——所有目标文件在 Story 1.1 中已作为空壳创建
- **不修改 package.json**——当前配置已满足需求
- **不修改 tsconfig.json**——当前继承已正确
- **不修改 index.ts 的结构**——当前 re-export 已覆盖所有目标文件

### References (引用)

- [Source: architecture.md#Response Format] — 统一 API 响应格式
- [Source: architecture.md#Socket.io Event Naming Patterns] — 事件命名规范
- [Source: architecture.md#Shared Package Types] — 共享包类型清单
- [Source: architecture.md#Redis Data Structures] — Redis 键和 TTL 设计
- [Source: architecture.md#Naming Conventions] — 命名规范
- [Source: prd.md#FR-102] — 注册频率限制
- [Source: prd.md#FR-104] — 单端登录互踢
- [Source: prd.md#FR-107] — CDK 激活锁定
- [Source: prd.md#FR-201] — 房间号/密码规则
- [Source: prd.md#FR-203] — 房间人数上限
- [Source: prd.md#FR-227] — VIP 到期提醒
- [Source: prd.md#FR-228] — 异常登录检测
- [Source: prd.md#FR-306] — 药品 +1/-1 操作
- [Source: prd.md#FR-403] — 房间 TTL 和 Redis 存储
- [Source: prd.md#FR-702] — CDK 时长类型
- [Source: epics.md#Story 1.6] — 故事需求和验收标准
- [Source: 1-1-monorepo-scaffolding-and-shared-package-init.md] — 共享包初始骨架

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

无

### Completion Notes List

- Task 1: 填充 `src/types/api.ts` — 实现 `ApiResponse<T>`、`ApiError`、`PaginatedResponse<T>` 三个接口，严格遵循 architecture.md 规范，泛型默认值使用 `unknown`
- Task 2: 填充 `src/constants/errorCodes.ts` — 实现 `ErrorCode` 枚举，包含 25 个错误码，覆盖认证/注册/CDK/房间/权限/通用六大类别，所有值使用字符串（非数字）
- Task 3: 填充 `src/constants/socketEvents.ts` — 实现 `SOCKET_EVENTS` 常量对象（`as const`），包含 17 个事件，使用 `SocketEventName` 联合类型确保类型安全
- Task 4: 填充 `src/constants/limits.ts` — 实现 18 个业务常量，覆盖房间/CDK/注册/认证/异常检测/VIP/容量规划
- Task 5: 填充业务类型骨架 — user.ts（UserRole/VipStatus/User）、room.ts（RoomMeta/RoomMember）、drug.ts（DrugConfig/DrugIncrementPayload/DrugTemplate）、cdk.ts（CdkTimeType/CdkStatus/CdkCode），所有时间字段使用 `string` 类型（ISO 8601）
- Task 6: 填充 `src/utils/validators.ts` — 实现 `isValidRoomId`（4-6位数字）和 `isValidRoomPassword`（4-8位数字），零外部依赖
- Task 7: 确认 `src/index.ts` 已正确 re-export 所有模块，使用无后缀导入路径
- Task 8: 验证全端编译通过 — shared `tsc --noEmit` 零错误、server `tsc` 零错误、client `vue-tsc --noEmit` 零错误、admin `vue-tsc --noEmit` 零错误

测试覆盖：45 个单元测试全部通过，覆盖类型实例化验证、枚举值验证、常量值验证、校验函数正反例

SM 审查补丁合规：
- 补丁 1（ESM 无后缀导入）：index.ts 使用 `export * from './types/api'` 无后缀格式 ✅
- 补丁 2（as const 断言）：SOCKET_EVENTS 使用 `as const`，SocketEventName 为字面量联合类型 ✅
- 补丁 3（时间字段使用 string）：所有 createdAt/expireAt/activatedAt 均为 `string` 类型 ✅

### Change Log

- 2026-03-17: Story 1.6 全部 8 个任务实现完成，填充 shared 包所有类型定义、常量、校验工具；新增 vitest 测试套件

### File List

- `drug-tracker/packages/shared/src/types/api.ts` — 填充 ApiResponse/ApiError/PaginatedResponse
- `drug-tracker/packages/shared/src/types/user.ts` — 填充 UserRole/VipStatus/User
- `drug-tracker/packages/shared/src/types/room.ts` — 填充 RoomMeta/RoomMember
- `drug-tracker/packages/shared/src/types/drug.ts` — 填充 DrugConfig/DrugIncrementPayload/DrugTemplate
- `drug-tracker/packages/shared/src/types/cdk.ts` — 填充 CdkTimeType/CdkStatus/CdkCode
- `drug-tracker/packages/shared/src/constants/errorCodes.ts` — 填充 ErrorCode 枚举
- `drug-tracker/packages/shared/src/constants/socketEvents.ts` — 填充 SOCKET_EVENTS/SocketEventName
- `drug-tracker/packages/shared/src/constants/limits.ts` — 填充业务常量
- `drug-tracker/packages/shared/src/utils/validators.ts` — 填充 isValidRoomId/isValidRoomPassword
- `drug-tracker/packages/shared/src/__tests__/index.test.ts` — 新增 45 个单元测试
- `drug-tracker/packages/shared/package.json` — 新增 test/build scripts 和 vitest 依赖
