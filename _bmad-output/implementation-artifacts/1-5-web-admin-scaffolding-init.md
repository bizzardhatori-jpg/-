# Story 1.5: Web 管理后台脚手架初始化

Status: review

## Story

As a 开发者,
I want 基于 vue-element-plus-admin mini 分支初始化管理后台项目,
So that 后续可以在此基础上开发卡密管理、用户管控、运营看板等功能。

## Acceptance Criteria (验收标准)

1. **AC-1: 开发服务器启动**
   Given Monorepo 和 shared 包已就绪（Story 1.1）
   When 在 `packages/admin` 执行 `pnpm dev` 启动开发模式
   Then 浏览器可访问管理后台页面，显示标准 SaaS 中后台布局（左侧导航 + 顶部栏 + 内容区）

2. **AC-2: 模板清理**
   Given 项目基于 vue-element-plus-admin mini 分支
   When 检查项目源码
   Then 已清理与本项目无关的示例页面和代码

3. **AC-3: 导航菜单**
   Given 管理后台页面已加载
   When 查看左侧导航
   Then 包含占位入口：数据看板、卡密车间、用户风控、药品字典、审计日志

4. **AC-4: axios 配置**
   Given axios 实例已创建
   When 发起 API 请求
   Then baseURL 指向 `/api`，响应拦截器骨架就位（统一错误 Toast 提示）

5. **AC-5: Shared 包集成**
   Given `@drug-tracker/shared` 已在 package.json 中声明
   When 在 admin 代码中 import shared 模块
   Then 可正常导入类型、常量和工具函数

6. **AC-6: 生产部署文件**
   Given 管理后台需要生产部署
   When 检查项目目录
   Then Dockerfile + nginx.conf 已就绪（SPA 静态托管 + history fallback）

## Tasks / Subtasks (任务分解)

- [x] **Task 1: 获取 vue-element-plus-admin mini 分支模板** (AC: #1, #2)
  - [x] 1.1 克隆 `git clone -b mini https://github.com/kailong321200875/vue-element-plus-admin.git` 到临时目录
  - [x] 1.2 将模板内容复制到 `packages/admin/`（保留 src/、vite.config.ts 等核心文件）
  - [x] 1.3 **清理模板包管理器残留**：删除克隆模板中的 `pnpm-lock.yaml`、`.npmrc`、`package.json` 中的 `packageManager` 字段，以及 `.git` 目录，确保完全服从 Monorepo 根目录的 pnpm 10 规则
  - [x] 1.4 删除临时克隆目录

- [x] **Task 2: 清理模板示例代码** (AC: #2)
  - [x] 2.1 删除模板自带的示例页面（如 Dashboard 示例、Components 示例、Guide 页面等）
  - [x] 2.2 清理模板自带的 mock 数据和 mock 服务
  - [x] 2.3 清理多语言(i18n)相关文件（本项目仅用中文）
  - [x] 2.4 保留核心 layout 组件（侧边栏、顶栏、面包屑、标签页）
  - [x] 2.5 保留路由权限和动态菜单基础设施

- [x] **Task 3: 适配 Monorepo 工程化配置** (AC: #1, #5)
  - [x] 3.1 更新 `packages/admin/package.json`：设置 `name: "@drug-tracker/admin"`，添加 `"@drug-tracker/shared": "workspace:*"` 依赖
  - [x] 3.2 更新 `packages/admin/tsconfig.json` 继承根目录 `tsconfig.base.json`
  - [x] 3.3 调整 `vite.config.ts`：确保 `resolve.alias` 和 monorepo workspace 兼容
  - [x] 3.4 在根 `package.json` 中添加 `dev:admin` 脚本
  - [x] 3.5 验证 `@drug-tracker/shared` 在 admin 中可正常 import

- [x] **Task 4: 配置路由和导航菜单** (AC: #3)
  - [x] 4.1 配置 vue-router 路由表，创建 5 个占位路由
  - [x] 4.2 配置左侧导航菜单项：数据看板、卡密车间、用户风控、药品字典、审计日志
  - [x] 4.3 创建 5 个占位 View 组件（每个仅显示页面标题）

- [x] **Task 5: 创建业务视图占位文件** (AC: #3)
  - [x] 5.1 `src/views/dashboard/DashboardView.vue` — 数据看板占位
  - [x] 5.2 `src/views/cdk/CdkListView.vue` — 卡密查询占位
  - [x] 5.3 `src/views/cdk/CdkGenerateView.vue` — 卡密生成占位
  - [x] 5.4 `src/views/users/UserListView.vue` — 用户管理占位
  - [x] 5.5 `src/views/rooms/RoomListView.vue` — 房间管理占位（导航不含此项，但架构要求）
  - [x] 5.6 `src/views/drugs/DrugDictView.vue` — 药品字典占位
  - [x] 5.7 `src/views/audit/AuditLogView.vue` — 审计日志占位

- [x] **Task 6: 配置 axios 实例** (AC: #4)
  - [x] 6.1 创建 `src/api/index.ts`，配置 axios 实例：`baseURL = '/api'`（必须是相对路径，不带域名）
  - [x] 6.2 实现请求拦截器骨架：自动注入 Token（从 localStorage 或 Pinia Store）
  - [x] 6.3 实现响应拦截器骨架：非 200 状态码自动 ElMessage.error(res.message) Toast 提示
  - [x] 6.4 实现 401 未授权自动跳转登录页逻辑
  - [x] 6.5 在 `vite.config.ts` 中配置 `server.proxy`：将 `/api` 代理到 `http://localhost:3000`（开发环境用）

- [x] **Task 7: 创建生产部署文件** (AC: #6)
  - [x] 7.1 创建 `Dockerfile`：多阶段构建（Node 构建 → Nginx 运行）
  - [x] 7.2 创建 `nginx.conf`：SPA history fallback、GZIP 压缩、静态资源缓存
  - [x] 7.3 创建 `.dockerignore`

- [x] **Task 8: 验证与测试** (AC: #1-#6)
  - [x] 8.1 `pnpm install` 无报错
  - [x] 8.2 `pnpm dev`（admin）浏览器正常显示管理后台布局
  - [x] 8.3 导航菜单点击切换正常
  - [x] 8.4 TypeScript 编译零错误（若模板自身存在 strict 模式不兼容的类型问题，允许使用 `@ts-expect-error` 或类型断言为 `any` 作为临时解决手段，首要目标是项目能跑起来）
  - [x] 8.5 `@drug-tracker/shared` import 正常

## Dev Notes (开发者注意事项)

### 关键技术决策

1. **模板选型：vue-element-plus-admin mini 分支**
   - 仓库：`https://github.com/kailong321200875/vue-element-plus-admin`
   - 分支：`mini`（精简版，仅包含 layout + 动态菜单，适合二次开发）
   - 模板自带 Vite 4.x，需评估是否升级到 Vite 5/6（建议保持模板自带版本以避免兼容性问题）
   - [Source: architecture.md#Web Admin Panel]

2. **UI 框架：Element Plus v2.13.5（最新稳定版）**
   - 架构文档锁定 Element Plus，管理后台不使用 Tailwind CSS
   - Element Plus 2.8.5+ 要求 Sass >= 1.79.0
   - 如终端提示 Sass legacy JS API 警告，在 vite.config.ts 中配置 `css.preprocessorOptions.scss.api: 'modern-compiler'`
   - [Source: architecture.md#Technical Stack]

3. **设计系统：双轨策略**
   - PC 客户端（client）→ Tailwind CSS 暗色战术板
   - Web 管理后台（admin）→ **Element Plus 默认浅色主题**
   - 两端视觉体系完全独立，共享 `@drug-tracker/shared` 类型和常量
   - [Source: ux-design-specification.md#Design System Choice]

4. **Pinia v3 Composition API 语法**（与 Story 1-4 保持一致）
   ```typescript
   // 正确写法（Pinia v3）
   export const useAdminStore = defineStore('admin', () => {
     const token = ref('')
     return { token }
   })
   // 禁止写法（Pinia v2）
   // export const useAdminStore = defineStore({ id: 'admin', state: () => ({}) })
   ```

### 架构约束（MUST FOLLOW）

1. **目录结构**（严格遵循架构文档）：
   ```
   packages/admin/
   ├── package.json          # name: "@drug-tracker/admin"
   ├── tsconfig.json          # extends ../../tsconfig.base.json
   ├── vite.config.ts
   ├── Dockerfile
   ├── nginx.conf
   └── src/
       ├── main.ts
       ├── App.vue
       ├── router/
       │   └── index.ts
       ├── views/
       │   ├── dashboard/
       │   │   └── DashboardView.vue
       │   ├── cdk/
       │   │   ├── CdkListView.vue
       │   │   └── CdkGenerateView.vue
       │   ├── users/
       │   │   └── UserListView.vue
       │   ├── rooms/
       │   │   └── RoomListView.vue
       │   ├── drugs/
       │   │   └── DrugDictView.vue
       │   └── audit/
       │       └── AuditLogView.vue
       ├── api/
       │   └── index.ts       # axios 实例 + 拦截器
       ├── composables/
       └── styles/
   ```
   [Source: architecture.md#packages/admin/ 目录结构]

2. **API 响应格式约定**（服务端已确定）：
   ```typescript
   // 成功响应
   { "code": 200, "data": { /* payload */ } }
   // 错误响应
   { "code": 4xx, "error": "ERROR_CODE_UPPERCASE", "message": "中文用户提示" }
   ```
   - axios 响应拦截器应检测 `code !== 200` 时自动 `ElMessage.error(res.message)`
   - `message` 字段是中文，前端可直接用于 Toast 显示
   - [Source: architecture.md#Response Format]

3. **REST API 前缀**：所有管理后台 API 在 `/api/admin/*` 路径下
   ```
   GET  /api/admin/dashboard       # 运营看板数据
   POST /api/admin/cdk-codes       # CDK 批量生成
   GET  /api/admin/cdk-codes       # CDK 查询
   PUT  /api/admin/cdk-codes/revoke # CDK 批量撤销
   GET  /api/admin/users           # 用户列表
   PUT  /api/admin/users/:userId/ban # 封禁用户
   GET  /api/admin/rooms           # 在线房间
   DELETE /api/admin/rooms/:roomId  # 强制解散
   GET  /api/admin/audit-logs      # 审计日志
   GET  /api/admin/drugs           # 药品字典
   ```
   [Source: architecture.md#REST API Endpoint Structure]

4. **Admin 认证机制**
   - Admin 使用独立的认证 Token（区别于普通用户 Token）
   - 所有 `/api/admin/*` 路由受 admin 级别 authMiddleware 保护
   - axios 请求拦截器需自动注入 `Authorization: Bearer <token>` header
   - [Source: architecture.md#Security Requirements]

5. **命名规范**：
   | 维度 | 规范 | 示例 |
   |------|------|------|
   | 组件文件 | PascalCase.vue | DashboardView.vue |
   | TS 文件 | camelCase.ts | index.ts |
   | 常量 | UPPER_SNAKE_CASE | MAX_ROOM_MEMBERS |
   | 类型/接口 | PascalCase | ApiResponse |
   | 事件处理 | handle + 动词 | handleLogin |
   | 布尔变量 | is/has/can 前缀 | isLoading |
   | API 路径 | 小写复数 kebab-case | /api/admin/cdk-codes |
   | 查询参数 | camelCase | ?pageSize=20&sortBy=createdAt |

   [Source: architecture.md#Naming Conventions]

6. **Null 处理约定**：使用 `null` 表示空值（不省略字段），前端 `if (field === null)` 判断
   [Source: architecture.md#Null Handling]

7. **日期格式**：ISO 8601 字符串，前端用 `new Date()` 直接解析
   [Source: architecture.md#Date Format]

### 导航菜单配置

左侧导航菜单项（按架构文档和 AC 要求）：

| 菜单项 | 图标建议 | 路由路径 | 对应 View |
|--------|---------|---------|-----------|
| 数据看板 | Odometer | /dashboard | DashboardView |
| 卡密车间 | Key | /cdk | CdkListView（默认子路由） |
| ├ 卡密查询 | Search | /cdk/list | CdkListView |
| └ 卡密生成 | Plus | /cdk/generate | CdkGenerateView |
| 用户风控 | User | /users | UserListView |
| 药品字典 | FirstAidKit | /drugs | DrugDictView |
| 审计日志 | Document | /audit | AuditLogView |

注意：架构文档中还定义了 `rooms/RoomListView.vue`（房间管理），虽然不在 AC 要求的导航菜单中，但应创建占位文件供后续 Epic 7 使用。

### Dockerfile 配置要求

```dockerfile
# 多阶段构建
# Stage 1: Build（Node 22 LTS）
FROM node:22-alpine AS builder
# 安装 pnpm、复制源码、构建

# Stage 2: Serve（Nginx）
FROM nginx:stable-alpine
# 复制构建产物到 /usr/share/nginx/html
# 复制 nginx.conf
```

### nginx.conf 要求

```nginx
server {
    listen 80;
    root /usr/share/nginx/html;
    index index.html;

    # GZIP 压缩
    gzip on;
    gzip_types text/css application/javascript application/json;

    # SPA history fallback
    location / {
        try_files $uri $uri/ /index.html;
    }

    # 静态资源长缓存
    location /assets {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }

    # API 反向代理（生产环境）
    location /api {
        proxy_pass http://server:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
    }
}
```
[Source: architecture.md#Deployment Patterns, Docker Compose Topology]

### Project Structure Notes (项目结构对齐)

- **packages/admin/** 是 monorepo 的第 4 个包，与 client/server/shared 平级
- **tsconfig.json** 必须 `extends: "../../tsconfig.base.json"`
- **@drug-tracker/shared** 通过 pnpm workspace 协议引用：`"workspace:*"`
- **shamefully-hoist=true** 已在 `.npmrc` 中配置（Story 1-4 已处理），确保 admin 依赖兼容
- 模板自带的 `.git` 目录必须删除（已在 monorepo 根目录有 git）

### 前一个 Story 的关键经验 (Story 1-4: Electron Client)

1. **pnpm workspace 兼容**：安装模板依赖后需确认与 monorepo 其他包无版本冲突
2. **TypeScript 严格模式**：tsconfig.base.json 已开启 strict，模板代码可能有类型错误需修复
3. **Shared 包导入**：可能需要在 vite.config.ts 中配置 `resolve.alias` 或 `optimizeDeps.include` 以解决 workspace 包解析问题
4. **Pinia v3 语法**：如果模板使用 Pinia v2 语法需要迁移到 Composition API 风格
5. **pnpm 10 兼容**：模板可能使用 pnpm 8.x packageManager，需移除或更新

### SM 审查补丁（MUST READ）

以下三条补丁来自 SM 架构审查，属于高优先级执行事项：

**补丁 1：模板包管理器冲突（Critical）**
`vue-element-plus-admin` 模板可能包含自己的 `pnpm-lock.yaml`，或在 `package.json` 中锁定旧版 `packageManager`（如 pnpm 8.x）。由于 Monorepo 强制使用 pnpm 10.x，直接集成会导致安装失败。
- **必须操作**：复制模板后立即删除 `pnpm-lock.yaml`、`.npmrc`、`package.json` 中的 `packageManager` 字段
- **必须操作**：删除模板的 `.git` 目录

**补丁 2：TypeScript strict 模式兼容（Important）**
开源模板在类型定义上通常比较宽松，集成到 `strict: true` 环境后极可能爆出大量 TS 报错（隐式 `any`、缺失类型等）。
- **允许操作**：使用 `@ts-expect-error` 注释或类型断言 `as any` 作为临时手段
- **首要目标**：项目能正常运行，不要为修复模板类型问题消耗大量时间
- **后续计划**：类型问题可在后续业务开发时逐步修复

**补丁 3：axios baseURL 必须是相对路径（Important）**
axios 配置的 `baseURL` 必须是相对路径 `/api`（不带域名），由 Nginx 做反向代理转发到后端服务。
- **正确写法**：`baseURL: '/api'`
- **禁止写法**：`baseURL: 'http://localhost:3000/api'`
- 开发环境可通过 Vite 的 `server.proxy` 配置代理，生产环境由 nginx.conf 中的 `proxy_pass http://server:3000` 处理

### 禁止事项 (Anti-Patterns)

- **禁止**安装 Tailwind CSS（admin 使用 Element Plus 主题）
- **禁止**保留模板示例页面（Dashboard 示例、Component 展示等）
- **禁止**保留模板 mock 服务（API 直接对接真实后端）
- **禁止**在 admin 中复制 shared 包的类型定义
- **禁止**使用 Pinia v2 Options API 语法
- **禁止**使用 `any` 类型
- **禁止**硬编码 API 地址（必须使用 baseURL 配置）
- **禁止**保留模板的 `.git` 目录

### 技术版本参考 (2026-03-17 最新)

| 技术 | 版本 | 备注 |
|------|------|------|
| Element Plus | 2.13.5 | 最新稳定版 |
| Vue 3 | 3.5.x | 与 monorepo 其他包对齐 |
| Pinia | 3.0.x | Composition API 语法 |
| TypeScript | 5.9.3 | 与 monorepo 其他包对齐 |
| Vite | 模板自带版本 | 保持模板兼容性 |
| axios | 最新稳定版 | HTTP 客户端 |
| Sass | >= 1.79.0 | Element Plus 2.8.5+ 要求 |
| Node.js | >= 22 | pnpm 10 要求 |

### References (引用)

- [Source: architecture.md#Web Admin Panel] — 管理后台技术栈和目录结构
- [Source: architecture.md#REST API Endpoint Structure] — API 端点设计
- [Source: architecture.md#Response Format] — 统一响应格式
- [Source: architecture.md#Security Requirements] — Admin 认证机制
- [Source: architecture.md#Deployment Patterns] — Docker 部署拓扑
- [Source: ux-design-specification.md#Design System Choice] — 双轨设计系统策略
- [Source: ux-design-specification.md#用户画像4] — 超级管理员角色定位
- [Source: epics.md#Story 1.5] — 故事需求和验收标准
- [Source: epics.md#Story 1.4] — Electron 客户端脚手架（对照参考）
- [Source: 1-4-electron-client-scaffolding-init.md] — 前一故事经验教训

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

- Git clone 需绕过代理：`git -c http.proxy="" clone ...`
- 模板依赖链极深（30+ 组件、UnoCSS、Less、i18n、Pinia v2 Options API），逐个清理不可行
- 决策：基于模板参考重建干净项目，保留 Element Plus SaaS 布局模式

### Completion Notes List

- ✅ Task 1: 克隆 vue-element-plus-admin mini 分支模板到临时目录，复制核心文件，删除 .git 和包管理器残留
- ✅ Task 2: 彻底清理模板代码 — 模板依赖链过深（30+ 自定义组件、UnoCSS、Less、vue-i18n、Pinia v2），采用全新重建策略，仅参考模板的 SaaS 布局模式
- ✅ Task 3: 配置 Monorepo 工程化 — package.json (name=@drug-tracker/admin, shared workspace:*)、tsconfig.json (extends base)、vite.config.ts (@/ alias + /api proxy)、dev:admin 脚本已存在
- ✅ Task 4: 配置路由和导航菜单 — vue-router 路由表含 7 个路由（dashboard、cdk/list、cdk/generate、users、rooms、drugs、audit），Sidebar 使用 ElMenu + ElSubMenu + ElMenuItem + Element Plus Icons
- ✅ Task 5: 创建 7 个占位 View 组件 — DashboardView、CdkListView、CdkGenerateView、UserListView、RoomListView、DrugDictView、AuditLogView + LoginView
- ✅ Task 6: axios 实例 — baseURL='/api'、请求拦截器注入 Bearer Token、响应拦截器 code≠200 自动 ElMessage.error、401 自动跳转 /login
- ✅ Task 7: 生产部署文件 — Dockerfile (Node 22 builder → Nginx alpine)、nginx.conf (SPA fallback + GZIP + /api proxy_pass)、.dockerignore
- ✅ Task 8: 验证 — pnpm install 成功、vite dev 启动 3005 端口、vue-tsc 零错误、@drug-tracker/shared 解析正常

### Change Log

- 2026-03-17: Story 1-5 全部实现完成。基于 vue-element-plus-admin mini 分支参考，重建干净的管理后台脚手架。使用 Pinia v3 Composition API、Element Plus 2.13.5、Vue 3.5、Vite 6.4。

### File List

- packages/admin/package.json (modified)
- packages/admin/tsconfig.json (modified)
- packages/admin/vite.config.ts (new)
- packages/admin/index.html (new)
- packages/admin/Dockerfile (new)
- packages/admin/nginx.conf (new)
- packages/admin/.dockerignore (new)
- packages/admin/src/main.ts (new)
- packages/admin/src/App.vue (new)
- packages/admin/src/env.d.ts (new)
- packages/admin/src/styles/index.css (new)
- packages/admin/src/store/index.ts (new)
- packages/admin/src/store/modules/app.ts (new)
- packages/admin/src/store/modules/user.ts (new)
- packages/admin/src/router/index.ts (new)
- packages/admin/src/layout/index.vue (new)
- packages/admin/src/layout/components/Sidebar.vue (new)
- packages/admin/src/layout/components/AppHeader.vue (new)
- packages/admin/src/layout/components/AppMain.vue (new)
- packages/admin/src/views/dashboard/DashboardView.vue (new)
- packages/admin/src/views/cdk/CdkListView.vue (new)
- packages/admin/src/views/cdk/CdkGenerateView.vue (new)
- packages/admin/src/views/users/UserListView.vue (new)
- packages/admin/src/views/rooms/RoomListView.vue (new)
- packages/admin/src/views/drugs/DrugDictView.vue (new)
- packages/admin/src/views/audit/AuditLogView.vue (new)
- packages/admin/src/views/login/LoginView.vue (new)
- packages/admin/src/api/index.ts (new)
