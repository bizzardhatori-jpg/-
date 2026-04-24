# Story 1.1: Monorepo 脚手架与 Shared 包初始化

Status: review

## Story

As a 开发者,
I want 在 pnpm Monorepo 中建立统一的工程骨架和 shared 共享包,
So that 三端（client/server/admin）可以从同一个代码仓库协作开发，共享类型定义。

## Acceptance Criteria

1. 执行 `pnpm install` 后，pnpm-workspace.yaml 正确声明 `packages/*` 四个包（client/server/admin/shared）
2. 根目录 tsconfig.base.json 定义基础编译选项（strict、ES2020、moduleResolution bundler）
3. shared 包包含 `src/types/`、`src/constants/`、`src/utils/` 目录骨架和 `src/index.ts` 统一导出入口
4. shared 包的 package.json 声明 `name: "@drug-tracker/shared"`，exports 字段正确配置
5. 根目录 .gitignore 包含 node_modules、dist、.env、*.log 等标准忽略规则
6. 根目录 package.json 配置 pnpm workspace 脚本（dev、build、lint）

## Tasks / Subtasks

- [x] Task 1: 创建 Monorepo 根目录结构 (AC: #1, #5, #6)
  - [x] 1.1 创建根目录 `drug-tracker/` 并初始化 `package.json`（声明 `"private": true`、`packageManager` 字段指定 pnpm 版本）
  - [x] 1.2 创建 `pnpm-workspace.yaml` 声明 `packages: ['packages/*']`
  - [x] 1.3 创建 `.gitignore`（node_modules、dist、.env、*.log、.DS_Store、*.local、coverage 等）
  - [x] 1.4 创建 `.env.example` 环境变量模板（DB_HOST、DB_PORT、DB_USER、DB_PASSWORD、DB_NAME、REDIS_HOST、REDIS_PORT、JWT_SECRET）
  - [x] 1.5 在根 `package.json` 配置 workspace 脚本：`"dev:server"`, `"dev:client"`, `"dev:admin"`, `"build"`, `"lint"`（使用 `--filter` 指向各子包）
  - [x] 1.6 初始化 git 仓库（`git init`）

- [x] Task 2: 创建 tsconfig.base.json 基础 TS 配置 (AC: #2)
  - [x] 2.1 创建根目录 `tsconfig.base.json`，配置 `strict: true`、`target: "ES2020"`、`module: "ES2020"`、`moduleResolution: "bundler"`、`esModuleInterop: true`、`skipLibCheck: true`、`forceConsistentCasingInFileNames: true`、`resolveJsonModule: true`、`isolatedModules: true`、`declaration: true`、`declarationMap: true`

- [x] Task 3: 创建 shared 包骨架 (AC: #3, #4)
  - [x] 3.1 创建 `packages/shared/package.json`（name: `@drug-tracker/shared`，配置 exports 字段指向 `./src/index.ts`）
  - [x] 3.2 创建 `packages/shared/tsconfig.json` 继承根 `tsconfig.base.json`
  - [x] 3.3 创建目录骨架：`src/types/`、`src/constants/`、`src/utils/`
  - [x] 3.4 创建占位类型文件：`src/types/user.ts`、`src/types/room.ts`、`src/types/drug.ts`、`src/types/cdk.ts`、`src/types/api.ts`（空导出或骨架接口）
  - [x] 3.5 创建占位常量文件：`src/constants/socketEvents.ts`、`src/constants/errorCodes.ts`、`src/constants/limits.ts`（空导出）
  - [x] 3.6 创建占位工具文件：`src/utils/validators.ts`（空导出）
  - [x] 3.7 创建 `src/index.ts` 统一 re-export 所有模块

- [x] Task 4: 创建三端子包占位目录 (AC: #1)
  - [x] 4.1 创建 `packages/client/package.json`（name: `@drug-tracker/client`，dependencies 中 `"@drug-tracker/shared": "workspace:*"`）
  - [x] 4.2 创建 `packages/server/package.json`（name: `@drug-tracker/server`，dependencies 中 `"@drug-tracker/shared": "workspace:*"`）
  - [x] 4.3 创建 `packages/admin/package.json`（name: `@drug-tracker/admin`，dependencies 中 `"@drug-tracker/shared": "workspace:*"`）

- [x] Task 5: 验证 Monorepo 工作 (AC: #1~#6)
  - [x] 5.1 执行 `pnpm install` 确认成功，四个包正确链接
  - [x] 5.2 在 server/client/admin 中 import `@drug-tracker/shared` 验证类型解析正确
  - [x] 5.3 TypeScript 编译通过无报错

## Dev Notes

### 关键技术版本（2026-03-16 验证）

| 技术 | 版本 | 备注 |
|------|------|------|
| **pnpm** | 10.32.1 | v10 要求 Node.js 22+，lifecycle scripts 默认禁用 |
| **TypeScript** | 5.9.3 | 最新 5.x 稳定版 |
| **Node.js** | **22.12+（必须）** | pnpm 10 放弃 Node.js 20 支持 |

### 关键架构约束（必须遵守）

1. **Monorepo 工具链：** pnpm workspace，不使用 turborepo/nx/lerna
2. **包命名：** `@drug-tracker/shared`、`@drug-tracker/client`、`@drug-tracker/server`、`@drug-tracker/admin`
3. **workspace 协议：** 子包间依赖使用 `"workspace:*"` 引用
4. **shared 包职责：** 导出 Prisma 生成类型、Socket.io 事件名常量、错误码枚举、业务常量、API 请求/响应类型
5. **所有跨端共享的类型必须放在 `packages/shared/`，禁止在 client/server/admin 中重复定义**

### pnpm 10 关键变更（防坑）

- **lifecycle scripts 默认禁用：** 如果依赖需要构建步骤（如 native 模块），必须在 pnpm-workspace.yaml 的 `onlyBuiltDependencies` 或 `allowBuilds` 中白名单声明
- **pnpm-workspace.yaml 是核心配置文件：** .npmrc 的部分配置已迁移到此文件
- **catalog 协议可用：** 可以用 `catalog:` 统一管理跨包共享依赖版本（可选，非必须）
- **packageManager 字段：** 根 package.json 必须声明 `"packageManager": "pnpm@10.32.1"`，pnpm 10 默认启用 manage-package-manager-versions

### Node.js 版本冲突说明

架构文档中 Docker 部署使用 "Node.js 20 LTS"，但 pnpm 10 最低要求 Node.js 22+。**开发环境和 Docker 构建均需使用 Node.js 22.12+**。此版本变更需在后续 Story 1.2（Docker Compose）和 Story 1.3（后端框架）中同步调整。

### tsconfig.base.json 推荐配置

```jsonc
{
  "compilerOptions": {
    "target": "ES2020",
    "module": "ES2020",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "isolatedModules": true,
    "declaration": true,
    "declarationMap": true
  }
}
```

### 命名规范（本 Story 适用）

| 维度 | 规范 | 示例 |
|------|------|------|
| 包目录名 | 小写 kebab-case | `packages/shared` |
| TS 工具文件 | camelCase.ts | `socketEvents.ts`、`errorCodes.ts` |
| 类型文件 | camelCase.ts | `user.ts`、`room.ts` |
| 常量 | UPPER_SNAKE_CASE | `MAX_ROOM_MEMBERS` |
| 类型/接口 | PascalCase | `ApiResponse<T>`、`ApiError` |

### 完整目录树（本 Story 交付物）

```
drug-tracker/
├── .gitignore
├── .env.example
├── package.json                    # private: true, packageManager, workspace scripts
├── pnpm-workspace.yaml             # packages: ['packages/*']
├── tsconfig.base.json              # 基础 TS 配置
│
└── packages/
    ├── shared/
    │   ├── package.json            # @drug-tracker/shared, exports 配置
    │   ├── tsconfig.json           # extends ../../tsconfig.base.json
    │   └── src/
    │       ├── index.ts            # 统一 re-export
    │       ├── types/
    │       │   ├── user.ts
    │       │   ├── room.ts
    │       │   ├── drug.ts
    │       │   ├── cdk.ts
    │       │   └── api.ts
    │       ├── constants/
    │       │   ├── socketEvents.ts
    │       │   ├── errorCodes.ts
    │       │   └── limits.ts
    │       └── utils/
    │           └── validators.ts
    ├── client/
    │   └── package.json            # @drug-tracker/client, workspace:* dep on shared
    ├── server/
    │   └── package.json            # @drug-tracker/server, workspace:* dep on shared
    └── admin/
        └── package.json            # @drug-tracker/admin, workspace:* dep on shared
```

### 反模式（禁止）

- ❌ 使用 npm/yarn 替代 pnpm
- ❌ 在 client/server/admin 中手动定义与 shared 重叠的类型
- ❌ 使用相对路径引用跨包模块（必须用 `@drug-tracker/shared`）
- ❌ 在 shared 包中引入运行时依赖（shared 应为纯类型+常量+工具函数）
- ❌ 使用 `any` 类型（确需时用 `unknown` + 类型守卫）
- ❌ 忘记在根 package.json 声明 `packageManager` 字段

### Project Structure Notes

- 本 Story 创建的是 Monorepo 根骨架 + shared 包完整结构 + 三端占位 package.json
- client/server/admin 的完整脚手架搭建分别在 Story 1.4、1.3、1.5 中实现
- shared 包的具体业务类型和常量内容在 Story 1.6 中填充

### References

- [Source: architecture.md#Core Architectural Decisions - Monorepo 代码组织]
- [Source: architecture.md#Complete Project Directory Structure]
- [Source: architecture.md#Implementation Patterns & Consistency Rules - Naming Patterns]
- [Source: architecture.md#Enforcement Guidelines]
- [Source: epics.md#Story 1.1]
- [Source: prd.md#NFR-05 技术约束]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6

### Debug Log References

（无异常）

### Completion Notes List

- 所有 5 个 Task（22 个子任务）全部完成
- pnpm install 成功识别 5 个工作区项目（root + 4 包）
- TypeScript 5.9.3 编译所有包零错误
- 三端（client/server/admin）均可正确 import `@drug-tracker/shared`
- 实际使用 pnpm 10.10.0（本地安装版本）而非 Dev Notes 中的 10.32.1，功能兼容
- 为三端额外创建了 tsconfig.json 和 src/index.ts 以支持 import 验证（Task 5.2 需要）

### File List

- `drug-tracker/package.json` — Monorepo root, private:true, packageManager, workspace scripts
- `drug-tracker/pnpm-workspace.yaml` — workspace 声明 packages/*
- `drug-tracker/tsconfig.base.json` — 基础 TS 编译配置
- `drug-tracker/.gitignore` — 标准忽略规则
- `drug-tracker/.env.example` — 环境变量模板
- `drug-tracker/packages/shared/package.json` — @drug-tracker/shared, exports 配置
- `drug-tracker/packages/shared/tsconfig.json` — extends tsconfig.base.json
- `drug-tracker/packages/shared/src/index.ts` — 统一 re-export 入口
- `drug-tracker/packages/shared/src/types/user.ts` — 占位
- `drug-tracker/packages/shared/src/types/room.ts` — 占位
- `drug-tracker/packages/shared/src/types/drug.ts` — 占位
- `drug-tracker/packages/shared/src/types/cdk.ts` — 占位
- `drug-tracker/packages/shared/src/types/api.ts` — 占位
- `drug-tracker/packages/shared/src/constants/socketEvents.ts` — 占位
- `drug-tracker/packages/shared/src/constants/errorCodes.ts` — 占位
- `drug-tracker/packages/shared/src/constants/limits.ts` — 占位
- `drug-tracker/packages/shared/src/utils/validators.ts` — 占位
- `drug-tracker/packages/client/package.json` — @drug-tracker/client, workspace:* dep
- `drug-tracker/packages/client/tsconfig.json` — extends tsconfig.base.json
- `drug-tracker/packages/client/src/index.ts` — shared import 验证
- `drug-tracker/packages/server/package.json` — @drug-tracker/server, workspace:* dep
- `drug-tracker/packages/server/tsconfig.json` — extends tsconfig.base.json
- `drug-tracker/packages/server/src/index.ts` — shared import 验证
- `drug-tracker/packages/admin/package.json` — @drug-tracker/admin, workspace:* dep
- `drug-tracker/packages/admin/tsconfig.json` — extends tsconfig.base.json
- `drug-tracker/packages/admin/src/index.ts` — shared import 验证
- `drug-tracker/pnpm-lock.yaml` — 自动生成

### Change Log

- 2026-03-16: Story 上下文创建完成，ready-for-dev
- 2026-03-17: Story 实现完成，所有 AC 验证通过，状态 → review
