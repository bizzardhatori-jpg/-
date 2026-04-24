# Story 7.1: 管理员登录认证

Status: review

## Story

As a 管理员,
I want 通过独立的 Web 后台使用管理员账号密码登录,
So that 我可以进入管理后台执行运营管理操作。

## Acceptance Criteria (AC)

### AC1: Prisma Admin 模型与数据库表
```
Given 服务端已启动
When Prisma migrate 执行后
Then 数据库生成 `admins` 表，包含 id（自增主键）、username（唯一索引，VARCHAR(20)）、passwordHash（VARCHAR(72)）、createdAt 字段
And seed.ts 中预置一个默认超级管理员账号（username: admin, password: admin123）
```

### AC2: 管理员登录 API
```
Given 管理员在管理后台登录页输入账号密码
When 请求 `POST /api/admin/auth/login`
Then 验证通过后签发 Admin JWT（与用户 JWT 隔离，payload 含 adminId、role: 'admin'）
And 返回 `{ code: 200, data: { token, admin: { id, username } } }`
```

### AC3: Admin JWT 无效或过期
```
Given 管理员 JWT 无效或过期
When 访问任何 `/api/admin/*` 接口
Then 返回 `{ code: 401, error: "ADMIN_UNAUTHORIZED" }`
```

### AC4: 管理后台前端路由守卫
```
Given 管理后台前端
When 未登录状态访问任何管理页面
Then Vue Router 路由守卫拦截，重定向至管理员登录页
```

## Tasks / Subtasks

- [x] Task 1: Prisma Schema 新增 Admin 模型 (AC: #1)
  - [x] 1.1 在 `schema.prisma` 新增 `Admin` 模型（id, username, passwordHash, createdAt）
  - [x] 1.2 执行 `npx prisma migrate dev --name add-admin-model`
  - [x] 1.3 验证 `admins` 表已创建

- [x] Task 2: seed.ts 预置默认管理员 (AC: #1)
  - [x] 2.1 在 `seed.ts` 中新增默认管理员 upsert（username: admin, 密码 bcrypt hash）
  - [x] 2.2 执行 seed 验证管理员记录写入

- [x] Task 3: 创建 adminAuthService 登录函数 (AC: #2)
  - [x] 3.1 新建 `packages/server/src/services/adminAuthService.ts`
  - [x] 3.2 实现 `loginAdmin(data: { username: string; password: string })` 函数
  - [x] 3.3 包含输入校验、bcrypt 比对（含 DUMMY_HASH 时序攻击防护）、JWT 签发、Redis session 写入

- [x] Task 4: 创建 Admin 登录与登出路由 (AC: #2)
  - [x] 4.1 新建 `packages/server/src/routes/admin/auth.ts`
  - [x] 4.2 实现 `POST /login` 路由
  - [x] 4.3 实现 `POST /logout` 路由（需 adminAuthMiddleware 保护，执行 `redisClient.del('admin:{adminId}:session')` 物理销毁 Redis session）
  - [x] 4.4 在 `app.ts` 中挂载到 `/api/admin/auth`

- [x] Task 5: 创建 adminAuthMiddleware (AC: #3)
  - [x] 5.1 新建 `packages/server/src/middleware/adminAuthMiddleware.ts`
  - [x] 5.2 验证 Admin JWT（payload 含 role: 'admin'）+ Redis `admin:{adminId}:session` 比对
  - [x] 5.3 扩展 Express Request 类型：`req.admin?: { adminId: number; username: string }`
  - [x] 5.4 修改 `routes/admin/drugs.ts` 将 `authMiddleware` 替换为 `adminAuthMiddleware`

- [x] Task 6: 前端 LoginView.vue 实现 (AC: #4)
  - [x] 6.1 实现 Element Plus 登录表单（用户名 + 密码 + 登录按钮）
  - [x] 6.2 表单验证（非空校验）
  - [x] 6.3 调用登录 API，存储 token 到 Pinia store + localStorage

- [x] Task 7: 前端登录 API 封装 (AC: #2)
  - [x] 7.1 新建 `packages/admin/src/api/auth.ts`
  - [x] 7.2 封装 `adminLogin(username, password)` 函数
  - [x] 7.3 封装 `adminLogout()` 函数（调用 `POST /admin/auth/logout`，供 Header 组件退出登录使用）

- [x] Task 8: 前端路由守卫实现 (AC: #4)
  - [x] 8.1 在 `router/index.ts` 添加 `router.beforeEach` 全局守卫
  - [x] 8.2 未登录访问非 /login 页面 → 重定向到 /login
  - [x] 8.3 已登录访问 /login → 重定向到 /dashboard

- [x] Task 9: 前端 user store 添加 login action (AC: #4)
  - [x] 9.1 在 `store/modules/user.ts` 添加 `login()` async action
  - [x] 9.2 调用 API → setToken → setUserInfo → router.push('/dashboard')

- [x] Task 10: 编写测试 (AC: #1~#4)
  - [x] 10.1 `adminAuthService.test.ts` — 登录成功、密码错误、用户不存在、输入校验
  - [x] 10.2 `adminAuthMiddleware.test.ts` — 有效 Token 通过、无效 Token 拒绝、非 admin role 拒绝
  - [x] 10.3 `routes/admin/auth.test.ts` — 完整登录流程集成测试

## Dev Notes

### 关键架构决策

#### 1. Admin 与 User 完全隔离的认证体系

管理员登录系统必须与普通用户登录**完全隔离**：

| 维度 | 普通用户 (User) | 管理员 (Admin) |
|------|----------------|---------------|
| Prisma 模型 | `User` → `users` 表 | `Admin` → `admins` 表 |
| 登录 API | `POST /api/auth/login` | `POST /api/admin/auth/login` |
| JWT Payload | `{ userId, username, isVip }` | `{ adminId, username, role: 'admin' }` |
| Redis Session Key | `user:{userId}:session` | `admin:{adminId}:session` |
| 中间件 | `authMiddleware` | `adminAuthMiddleware` |
| Token 存储 | client `localStorage('token')` | admin `localStorage('admin_token')` |

**为什么不复用 User 表加 role 字段？**
- 安全隔离：管理员凭据泄露不影响用户表，反之亦然
- 职责分离：管理员和用户是完全不同的实体，生命周期不同
- AC 要求：epics 明确指定 `admins` 表

#### 2. Prisma Admin 模型

```prisma
model Admin {
  id           Int      @id @default(autoincrement())
  username     String   @unique @db.VarChar(20)
  passwordHash String   @db.VarChar(72)
  createdAt    DateTime @default(now())

  @@map("admins")
}
```

**设计要点：**
- `passwordHash` VARCHAR(72) — bcryptjs 输出固定 60 字符，72 留余量
- 无 `updatedAt` — 管理员信息极少修改，不需要追踪
- 无 `role` 字段 — MVP 阶段只有超级管理员一种角色，后续可扩展
- `@@map("admins")` — 物理表名与 AC 要求一致

#### 3. seed.ts 预置管理员

```typescript
// seed.ts 新增（在已有的 drug seeding 后面追加）
import bcrypt from 'bcryptjs'

const defaultAdmin = {
  username: 'admin',
  password: 'admin123',
}

const passwordHash = await bcrypt.hash(defaultAdmin.password, 10)
await prisma.admin.upsert({
  where: { username: defaultAdmin.username },
  create: { username: defaultAdmin.username, passwordHash },
  update: {},  // 已存在则不更新密码
})
console.log('Seeded default admin: admin / admin123')
```

**注意：** seed.ts 已使用 ESM（`import ... from`）。bcryptjs 是 CJS 包，使用 `import bcrypt from 'bcryptjs'` 导入（与 authService.ts 一致）。seed.ts 中可以使用 Top-level Await（纯 ESM 环境）。

#### 4. adminAuthService.ts 完整实现

```typescript
// packages/server/src/services/adminAuthService.ts
import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { env } from '../config/env.js'
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode, TOKEN_EXPIRY_SECONDS } from '@drug-tracker/shared'
import { logger } from '../config/logger.js'

// 时序攻击防护 — Top-level Await（纯 ESM 原生支持）
const DUMMY_HASH = await bcrypt.hash('dummy_password_for_timing', 10)

const ADMIN_TOKEN_EXPIRY = 86400  // 24 小时，与用户 Token 一致

interface AdminLoginInput {
  username: string
  password: string
}

interface AdminLoginResult {
  token: string
  admin: { id: number; username: string }
}

export async function loginAdmin(data: AdminLoginInput): Promise<AdminLoginResult> {
  const { username, password } = data

  // 1. 输入校验
  if (!username || !password) {
    throw new AppError(400, ErrorCode.VALIDATION_ERROR, '请输入账号和密码')
  }

  // 2. 查询管理员
  const admin = await prisma.admin.findUnique({ where: { username } })

  // 3. 时序攻击防护：用户不存在时仍执行 bcrypt.compare
  if (!admin) {
    await bcrypt.compare(password, DUMMY_HASH)
    throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
  }

  // 4. 密码比对
  const valid = await bcrypt.compare(password, admin.passwordHash)
  if (!valid) {
    throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
  }

  // 5. 签发 Admin JWT — payload 含 role: 'admin' 与用户 JWT 区分
  const token = jwt.sign(
    { adminId: admin.id, username: admin.username, role: 'admin' },
    env.JWT_SECRET,
    { expiresIn: ADMIN_TOKEN_EXPIRY }
  )

  // 6. 写入 Redis session（Admin 独立 key 前缀）
  await redisClient.set(
    `admin:${admin.id}:session`,
    JSON.stringify({ token }),
    'EX',
    ADMIN_TOKEN_EXPIRY
  )

  logger.info(`Admin login: ${admin.username}`)

  return {
    token,
    admin: { id: admin.id, username: admin.username },
  }
}
```

**与用户 loginUser 的差异：**
- Redis key 前缀 `admin:` 而非 `user:`（隔离命名空间）
- JWT payload 含 `adminId` + `role: 'admin'`（非 `userId` + `isVip`）
- 无 `socketId`（管理后台不使用 WebSocket）
- 无 session 覆写读取（管理后台无互踢需求）

#### 5. adminAuthMiddleware.ts 完整实现

```typescript
// packages/server/src/middleware/adminAuthMiddleware.ts
import type { Request, Response, NextFunction } from 'express'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'
import { redisClient } from '../config/redis.js'
import { AppError } from './errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'

// Express Request 类型扩展
declare global {
  namespace Express {
    interface Request {
      admin?: {
        adminId: number
        username: string
      }
    }
  }
}

export async function adminAuthMiddleware(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    // 1. 提取 Token
    const authHeader = req.headers.authorization
    if (!authHeader?.startsWith('Bearer ')) {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '请先登录管理后台')
    }
    const token = authHeader.slice(7)

    // 2. 验证 JWT 签名和有效期
    let decoded: { adminId: number; username: string; role: string }
    try {
      decoded = jwt.verify(token, env.JWT_SECRET) as typeof decoded
    } catch {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '登录已过期，请重新登录')
    }

    // 3. 验证 role 为 admin（防止普通用户 Token 访问管理接口）
    if (decoded.role !== 'admin') {
      throw new AppError(403, ErrorCode.NOT_ADMIN, '非管理员，无权访问')
    }

    // 4. 比对 Redis session（防止旧 Token 继续使用）
    const sessionStr = await redisClient.get(`admin:${decoded.adminId}:session`)
    if (!sessionStr) {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '登录已过期，请重新登录')
    }
    const session = JSON.parse(sessionStr) as { token: string }
    if (session.token !== token) {
      throw new AppError(401, ErrorCode.NOT_ADMIN, '登录已过期，请重新登录')
    }

    // 5. 挂载管理员信息
    req.admin = {
      adminId: decoded.adminId,
      username: decoded.username,
    }

    next()
  } catch (err) {
    next(err)
  }
}
```

**关键防护：**
- `decoded.role !== 'admin'` — 即使普通用户 JWT 签名有效，role 校验也会拒绝
- Redis 比对使用 `admin:` 前缀 — 与用户 session 完全隔离
- 错误码使用 `ErrorCode.NOT_ADMIN` — 前端可据此做差异化处理

#### 6. Admin 登录路由

```typescript
// packages/server/src/routes/admin/auth.ts
import { Router } from 'express'
import type { Request, Response, NextFunction } from 'express'
import { loginAdmin } from '../../services/adminAuthService.js'
import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'
import { redisClient } from '../../config/redis.js'

const router = Router()

// POST /api/admin/auth/login — 管理员登录（公开接口，无需中间件）
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await loginAdmin(req.body)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})

// POST /api/admin/auth/logout — 管理员登出（需鉴权，物理销毁 Redis session）
router.post('/logout', adminAuthMiddleware, async (req: Request, res: Response, next: NextFunction) => {
  try {
    await redisClient.del(`admin:${req.admin!.adminId}:session`)
    res.json({ code: 200, data: { message: '登出成功' } })
  } catch (err) {
    next(err)
  }
})

export default router
```

**安全闭环：** `/logout` 路由受 `adminAuthMiddleware` 保护，执行 `redisClient.del` 物理销毁 Redis session。管理员登出后，即使 Token 被截获也无法通过 Redis 比对。
```typescript
import adminAuthRouter from './routes/admin/auth.js'
// 在现有路由下方添加
app.use('/api/admin/auth', adminAuthRouter)
```

**注意：** `/api/admin/auth` 路由**不**加 `adminAuthMiddleware`（登录本身是公开接口）。

#### 7. 修改现有 admin/drugs.ts 中间件

```typescript
// routes/admin/drugs.ts — 第 3 行修改
// 🔄 替换：import { authMiddleware } from '../../middleware/authMiddleware.js'
// ✅ 为：import { adminAuthMiddleware } from '../../middleware/adminAuthMiddleware.js'

// 第 12 行修改
// 🔄 替换：router.use(authMiddleware)
// ✅ 为：router.use(adminAuthMiddleware)
```

**当前 admin/drugs.ts 使用的是用户 authMiddleware，这是 Story 4.1 的临时方案。** 本 Story 必须替换为 adminAuthMiddleware，否则普通用户 Token 可以访问管理接口（安全漏洞）。

在 route handler 内部，之前使用 `req.user` 的地方需要改为 `req.admin`。当前 admin/drugs.ts 的 handler 没有使用 `req.user`，所以只需替换中间件导入即可。

#### 8. 前端 LoginView.vue 实现

```vue
<!-- packages/admin/src/views/login/LoginView.vue -->
<template>
  <div class="login-container">
    <div class="login-form">
      <h2 style="text-align: center; margin-bottom: 24px;">管理后台登录</h2>
      <el-form
        ref="formRef"
        :model="form"
        :rules="rules"
        label-width="0"
        @keyup.enter="handleLogin"
      >
        <el-form-item prop="username">
          <el-input
            v-model="form.username"
            placeholder="管理员账号"
            prefix-icon="User"
            size="large"
          />
        </el-form-item>
        <el-form-item prop="password">
          <el-input
            v-model="form.password"
            type="password"
            placeholder="密码"
            prefix-icon="Lock"
            show-password
            size="large"
          />
        </el-form-item>
        <el-form-item>
          <el-button
            type="primary"
            size="large"
            style="width: 100%"
            :loading="loading"
            @click="handleLogin"
          >
            登 录
          </el-button>
        </el-form-item>
      </el-form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, reactive } from 'vue'
import type { FormInstance, FormRules } from 'element-plus'
import { useUserStore } from '@/store/modules/user'
import { useRouter } from 'vue-router'
import { adminLogin } from '@/api/auth'
import { ElMessage } from 'element-plus'

const formRef = ref<FormInstance>()
const loading = ref(false)
const router = useRouter()
const userStore = useUserStore()

const form = reactive({
  username: '',
  password: '',
})

const rules: FormRules = {
  username: [{ required: true, message: '请输入管理员账号', trigger: 'blur' }],
  password: [{ required: true, message: '请输入密码', trigger: 'blur' }],
}

async function handleLogin() {
  const valid = await formRef.value?.validate().catch(() => false)
  if (!valid) return

  loading.value = true
  try {
    const res = await adminLogin(form.username, form.password)
    userStore.setToken(res.data.token)
    userStore.setUserInfo({ username: res.data.admin.username, role: 'admin' })
    router.push('/dashboard')
  } catch {
    // axios 响应拦截器已自动 ElMessage.error，此处不重复提示
  } finally {
    loading.value = false
  }
}
</script>

<style scoped>
.login-container {
  width: 100%;
  height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #f0f2f5;
}

.login-form {
  width: 400px;
  padding: 40px;
  background: #fff;
  border-radius: 8px;
  box-shadow: 0 2px 12px rgba(0, 0, 0, 0.1);
}
</style>
```

**UI 约束：**
- 使用 Element Plus 组件（ElForm、ElInput、ElButton）— 管理后台统一 UI 框架
- 浅色主题背景 `#f0f2f5` — 与已有 LoginView 样式基础保持一致
- prefix-icon 使用 Element Plus 图标名（User、Lock）
- Enter 键提交：`@keyup.enter="handleLogin"`
- loading 状态：防止重复提交

#### 9. 前端 API 封装

```typescript
// packages/admin/src/api/auth.ts
import request from './index'

interface AdminLoginResponse {
  code: 200
  data: {
    token: string
    admin: { id: number; username: string }
  }
}

export function adminLogin(username: string, password: string): Promise<AdminLoginResponse> {
  return request.post('/admin/auth/login', { username, password })
}

export function adminLogout(): Promise<{ code: 200; data: { message: string } }> {
  return request.post('/admin/auth/logout')
}
```

**注意：** `request` 已配置 `baseURL: '/api'`，所以路径只需 `/admin/auth/login`（不含 `/api` 前缀）。

#### 10. 前端路由守卫

```typescript
// router/index.ts — 在 export 之前添加
import { useUserStore } from '@/store/modules/user'

router.beforeEach((to, _from, next) => {
  const userStore = useUserStore()

  if (to.path === '/login') {
    // 已登录访问登录页 → 重定向到首页
    if (userStore.isLoggedIn) {
      next('/dashboard')
    } else {
      next()
    }
  } else {
    // 未登录访问其他页面 → 重定向到登录页
    if (!userStore.isLoggedIn) {
      next('/login')
    } else {
      next()
    }
  }
})
```

**注意：** 路由守卫必须在 `createRouter` 之后、`export` 之前添加。不能在路由定义的 `meta` 中做守卫（模板已清理，无内置守卫机制）。

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `schema.prisma` | 已有 User/CdkCode/DrugConfig 模型 | **修改**：新增 Admin 模型 |
| `seed.ts` | 已有 drug seeding | **修改**：追加默认管理员 seeding |
| `app.ts` | 已有路由挂载 | **修改**：新增 `/api/admin/auth` 路由 |
| `routes/admin/drugs.ts` | 使用 `authMiddleware` | **修改**：替换为 `adminAuthMiddleware` |
| `authMiddleware.ts` | 用户 JWT 验证 | **不修改**：保持现状 |
| `authService.ts` | 用户 loginUser | **不修改**：Admin 使用独立 service |
| `admin/LoginView.vue` | el-empty 占位 | **修改**：实现完整登录表单 |
| `admin/router/index.ts` | 已有路由定义 | **修改**：添加 beforeEach 守卫 |
| `admin/store/modules/user.ts` | 已有 token/userInfo 管理 | **修改**：完善 logout() 调用服务端登出 API 后再清空本地状态 |
| `admin/api/index.ts` | axios 实例+拦截器 | **不修改**：已有 401 处理和 Token 注入 |
| `ErrorCode` (shared) | 已有 NOT_ADMIN、INVALID_CREDENTIALS | **不修改**：直接使用 |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/server/prisma/schema.prisma` | 新增 Admin 模型 |
| **修改** | `packages/server/prisma/seed.ts` | 追加默认管理员 seeding |
| **新建** | `packages/server/src/services/adminAuthService.ts` | 管理员登录逻辑（loginAdmin） |
| **新建** | `packages/server/src/middleware/adminAuthMiddleware.ts` | Admin JWT 验证 + Redis session 比对 |
| **新建** | `packages/server/src/routes/admin/auth.ts` | POST /login 管理员登录路由 |
| **修改** | `packages/server/src/app.ts` | 新增 adminAuthRouter 路由挂载 |
| **修改** | `packages/server/src/routes/admin/drugs.ts` | authMiddleware → adminAuthMiddleware |
| **修改** | `packages/admin/src/views/login/LoginView.vue` | 实现完整登录表单 |
| **新建** | `packages/admin/src/api/auth.ts` | adminLogin API 封装 |
| **修改** | `packages/admin/src/router/index.ts` | 添加 beforeEach 路由守卫 |
| **新建** | `packages/server/src/services/adminAuthService.test.ts` | 登录 service 单元测试 |
| **新建** | `packages/server/src/middleware/adminAuthMiddleware.test.ts` | 中间件单元测试 |
| **新建** | `packages/server/src/routes/admin/auth.test.ts` | 登录路由集成测试 |

### 已有代码模式（必须遵循）

**1. ESM 导入路径（.js 后缀）：**
```typescript
// ✅ 正确（服务端内部导入必须带 .js）
import { prisma } from '../config/database.js'
import { redisClient } from '../config/redis.js'
import { AppError } from '../middleware/errorHandler.js'
import { env } from '../config/env.js'
import { logger } from '../config/logger.js'
```

**2. AppError 错误模式：**
```typescript
import { AppError } from '../middleware/errorHandler.js'
import { ErrorCode } from '@drug-tracker/shared'
throw new AppError(401, ErrorCode.INVALID_CREDENTIALS, '账号或密码错误')
```

**3. 路由 handler 模式（try/catch + next）：**
```typescript
router.post('/login', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const result = await loginAdmin(req.body)
    res.json({ code: 200, data: result })
  } catch (err) {
    next(err)
  }
})
```

**4. 服务层模式（导出命名函数，非 class）：**
```typescript
export async function loginAdmin(data: AdminLoginInput): Promise<AdminLoginResult> { ... }
```

**5. JWT 导入方式（CJS 包在 ESM 环境）：**
```typescript
import jwt from 'jsonwebtoken'     // ✅ default import 可用（已在 Story 2.3 验证）
import bcrypt from 'bcryptjs'       // ✅ default import 可用（已在 Story 2.1 验证）
```

**6. Redis 操作：**
```typescript
import { redisClient } from '../config/redis.js'
await redisClient.set(key, JSON.stringify(value), 'EX', ttl)
const raw = await redisClient.get(key)
const parsed = JSON.parse(raw!) as SomeType
```

**7. Pinia v3 Composition API（admin 前端）：**
```typescript
export const useUserStore = defineStore('user', () => {
  const token = ref('')
  // ...
  return { token, ... }
})
```

**8. API 响应格式：**
```typescript
// 成功
{ code: 200, data: { token, admin: { id, username } } }
// 错误
{ code: 4xx, error: "ERROR_CODE", message: "中文提示" }
```

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 普通用户 Token 可访问管理接口 | **致命** — adminAuthMiddleware 必须校验 `decoded.role === 'admin'`，当前 admin/drugs.ts 用的是用户 authMiddleware，必须替换 |
| 管理员 Token 可操作用户功能 | **无风险** — 用户 authMiddleware 检查 `user:{userId}:session`，admin Token 的 Redis key 是 `admin:{adminId}:session`，不会匹配 |
| seed.ts 硬编码明文密码 | **可接受** — 仅开发环境 seed，生产环境应修改默认密码。MVP 阶段可接受 |
| bcryptjs Top-level Await 在 seed.ts 中不可用 | **已验证** — seed.ts 是 ESM 环境，Top-level Await 原生支持 |
| Prisma migrate 失败（Admin 模型语法错误） | **必须** — 执行 `npx prisma validate` 验证 schema 语法后再 migrate |
| adminAuthMiddleware 与 authMiddleware 类型冲突（declare global） | **必须** — `req.admin` 使用独立属性名，不与 `req.user` 冲突 |
| 前端 Element Plus 图标未注册 | **注意** — 确认 `User` 和 `Lock` 图标已全局注册或按需导入 |
| 前端只清 localStorage 不调服务端登出，Redis session 残留 24 小时 | **必须** — logout() 必须先调用 `POST /admin/auth/logout` 物理销毁 Redis session，然后再清空本地 token。即使 API 调用失败也要清空本地状态（catch 后继续清空） |
| 路由守卫死循环（login → dashboard → login） | **必须** — 守卫中对 `/login` 路径做特殊处理，已登录则 next('/dashboard')，避免循环 |
| axios 拦截器 401 自动跳登录 + 路由守卫跳登录 双重跳转 | **无风险** — axios 拦截器用 `router.push('/login')`，路由守卫 `next('/login')`，最终只会跳一次 |
| Prisma generate 后类型未更新 | **必须** — `npx prisma migrate dev` 会自动执行 `prisma generate`，但如果手动改 schema 需先 generate |

### 测试策略

**测试框架：** Vitest（与项目一致）
**测试文件位置：** co-located（同目录就近放置）
**测试执行目录：** `packages/server`

**adminAuthService.test.ts：**
1. 登录成功：返回 token 和 admin 信息
2. 用户名不存在：返回 401（不泄露具体原因 + DUMMY_HASH 时序防护）
3. 密码错误：返回 401
4. 输入校验：空 username/password 返回 400
5. Redis session 正确写入（key: `admin:{id}:session`）
6. JWT payload 含 adminId + role: 'admin'

**adminAuthMiddleware.test.ts：**
1. 有效 Admin Token + Redis 匹配 → 通过，`req.admin` 正确挂载
2. 无 Authorization 头 → 401
3. 无效 Token 签名 → 401
4. Token 有效但 role 非 admin（普通用户 Token）→ 403
5. Token 有效但 Redis 中无 session → 401
6. Token 有效但与 Redis 不匹配 → 401

**routes/admin/auth.test.ts：**
1. 完整登录流程：POST /api/admin/auth/login → 200 + token
2. 登录失败：错误密码 → 401
3. 登录失败：空参数 → 400
4. 登出成功：POST /api/admin/auth/logout → 200 + Redis session 已删除
5. 登出未携带 Token：→ 401

**Mock 策略：**
```typescript
// adminAuthService.test.ts
vi.mock('../config/database.js', () => ({
  prisma: { admin: { findUnique: vi.fn() } }
}))
vi.mock('../config/redis.js', () => ({
  redisClient: { get: vi.fn(), set: vi.fn() }
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **1.5** Web 管理后台脚手架 | **基础** | LoginView.vue 占位、router、api/index.ts、user store 均由 1.5 创建 |
| **2.3** 用户登录与 Token 签发 | **参考** | authMiddleware + loginUser 模式可参考，但 Admin 需独立实现 |
| **4.1** 药品字典管理 | **修改** | admin/drugs.ts 的中间件需从 authMiddleware 替换为 adminAuthMiddleware |
| **7.2** 卡密批量生成 | **依赖本 Story** | 7.2 的 admin API 将使用 adminAuthMiddleware |
| **7.3-7.6** 后续管理功能 | **依赖本 Story** | 所有 admin 功能均依赖本 Story 的认证基础设施 |

### 上一故事关键经验（来自 Story 6.2 Dev Notes）

- **ESM 导入**：服务端内部导入必须带 `.js` 后缀
- **Top-level Await**：bcryptjs hash 使用 TLA（authService.ts 已有先例）
- **jsonwebtoken**：`import jwt from 'jsonwebtoken'` default import 可用
- **co-located 测试**：测试文件与源文件同目录
- **禁止 any 类型**
- **禁止外部 UI 库**（admin 使用 Element Plus）
- **从 `packages/server` 执行测试**

### Project Structure Notes

- `Admin` 模型新增在现有 `schema.prisma` 文件末尾
- `adminAuthService.ts` 新建在 `src/services/` — 与 authService.ts 平级
- `adminAuthMiddleware.ts` 新建在 `src/middleware/` — 与 authMiddleware.ts 平级
- `routes/admin/auth.ts` 新建在 `src/routes/admin/` — 与 admin/drugs.ts 平级
- `admin/src/api/auth.ts` 新建在管理后台 `src/api/` — 与 index.ts 平级
- `admin/LoginView.vue` 修改已有占位文件
- `admin/router/index.ts` 修改已有文件添加守卫

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 7.1: 管理员登录认证]
- [Source: _bmad-output/planning-artifacts/epics.md # FR-701 管理员登录]
- [Source: _bmad-output/planning-artifacts/epics.md # NFR-03 安全: 管理后台敏感操作审计日志]
- [Source: _bmad-output/implementation-artifacts/1-5-web-admin-scaffolding-init.md # 管理后台脚手架]
- [Source: _bmad-output/implementation-artifacts/2-3-user-login-and-token-issuance-server.md # JWT + Redis session 模式]
- [Source: packages/server/prisma/schema.prisma # 现有数据模型]
- [Source: packages/server/prisma/seed.ts # 现有 seed 脚本]
- [Source: packages/server/src/middleware/authMiddleware.ts # 用户 JWT 中间件模式]
- [Source: packages/server/src/services/authService.ts # loginUser 函数模式]
- [Source: packages/server/src/routes/admin/drugs.ts # 现有 admin 路由模式]
- [Source: packages/server/src/app.ts # 路由挂载模式]
- [Source: packages/server/src/config/env.ts # JWT_SECRET 环境变量]
- [Source: packages/admin/src/views/login/LoginView.vue # 登录页占位]
- [Source: packages/admin/src/store/modules/user.ts # admin_token 存储模式]
- [Source: packages/admin/src/router/index.ts # 路由定义]
- [Source: packages/admin/src/api/index.ts # axios 实例 + Bearer Token 注入]
- [Source: packages/shared/src/constants/errorCodes.ts # NOT_ADMIN、INVALID_CREDENTIALS]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- Prisma migrate 需先 `prisma generate` 才能在 seed.ts 使用新模型
- prisma.config.ts 缺少 seed 命令配置，已补充 `seed: 'npx tsx prisma/seed.ts'`
- admin/drugs.test.ts 的 mock 需同步更新：`authMiddleware` → `adminAuthMiddleware`

### Completion Notes List

- ✅ Task 1: Prisma Admin 模型已创建，migration 20260323011910_add_admin_model 已应用
- ✅ Task 2: seed.ts 追加默认管理员 admin/admin123，bcrypt hash 写入成功
- ✅ Task 3: adminAuthService.ts 实现完整 loginAdmin 函数（输入校验、DUMMY_HASH 时序防护、JWT 签发、Redis session 写入）
- ✅ Task 4: routes/admin/auth.ts 实现 POST /login（公开）和 POST /logout（adminAuthMiddleware 保护 + Redis 物理销毁），已挂载到 app.ts
- ✅ Task 5: adminAuthMiddleware.ts 实现（JWT 验证 + role='admin' 校验 + Redis session 比对），drugs.ts 中间件已替换
- ✅ Task 6: LoginView.vue 实现完整 Element Plus 登录表单（User/Lock 图标按需导入、表单验证、loading 状态、Enter 键提交）
- ✅ Task 7: api/auth.ts 封装 adminLogin 和 adminLogout 函数
- ✅ Task 8: router/index.ts 添加 beforeEach 路由守卫（未登录→/login，已登录访问/login→/dashboard）
- ✅ Task 9: user store 添加 login() async action 和完善 logout()（先调服务端 API 物理销毁 Redis session，失败也清空本地状态）
- ✅ Task 10: 3 个测试文件共 18 个测试用例全部通过，完整套件 211 个测试 0 回归
- ✅ 修复 admin/drugs.test.ts mock 从 authMiddleware 更新为 adminAuthMiddleware

### File List

- 修改: `drug-tracker/packages/server/prisma/schema.prisma` — 新增 Admin 模型
- 新建: `drug-tracker/packages/server/prisma/migrations/20260323011910_add_admin_model/migration.sql`
- 修改: `drug-tracker/packages/server/prisma/seed.ts` — 追加默认管理员 seeding
- 修改: `drug-tracker/packages/server/prisma.config.ts` — 添加 seed 命令配置
- 新建: `drug-tracker/packages/server/src/services/adminAuthService.ts` — 管理员登录逻辑
- 新建: `drug-tracker/packages/server/src/middleware/adminAuthMiddleware.ts` — Admin JWT 验证中间件
- 新建: `drug-tracker/packages/server/src/routes/admin/auth.ts` — 管理员登录/登出路由
- 修改: `drug-tracker/packages/server/src/app.ts` — 挂载 adminAuthRouter
- 修改: `drug-tracker/packages/server/src/routes/admin/drugs.ts` — authMiddleware → adminAuthMiddleware
- 修改: `drug-tracker/packages/server/src/routes/admin/drugs.test.ts` — 同步更新 mock
- 修改: `drug-tracker/packages/admin/src/views/login/LoginView.vue` — 实现完整登录表单
- 新建: `drug-tracker/packages/admin/src/api/auth.ts` — adminLogin/adminLogout API 封装
- 修改: `drug-tracker/packages/admin/src/router/index.ts` — 添加 beforeEach 路由守卫
- 修改: `drug-tracker/packages/admin/src/store/modules/user.ts` — 添加 login/完善 logout
- 新建: `drug-tracker/packages/server/src/services/adminAuthService.test.ts` — 7 个单元测试
- 新建: `drug-tracker/packages/server/src/middleware/adminAuthMiddleware.test.ts` — 6 个单元测试
- 新建: `drug-tracker/packages/server/src/routes/admin/auth.test.ts` — 5 个集成测试
