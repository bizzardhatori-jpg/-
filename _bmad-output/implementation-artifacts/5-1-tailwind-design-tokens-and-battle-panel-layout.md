# Story 5.1: Tailwind 设计令牌与战斗面板布局骨架

Status: review

## Story

As a 开发者,
I want 在 Tailwind 中配置完整的设计令牌系统并搭建战斗面板三段布局,
So that 后续所有战斗面板组件可以直接使用语义化的颜色、间距和动效类名，无需硬编码魔法数字。

## Acceptance Criteria (AC)

### AC1: Tailwind 设计令牌 — 战术色板
```
Given tailwind.config 配置完成
When 任意组件使用 Tailwind 类名
Then 可使用战术板色板：
  - bg-tactical (#1a1a2e) — 战斗面板主背景
  - bg-cell (#16213e) — 网格单元格默认背景
  - bg-cell-hover (#0f3460) — 单元格悬浮
  - bg-cell-flash (#e94560) — 自己+1操作高亮闪烁
  - text-data (#e0e0e0) — 网格数字默认颜色
  - text-secondary (#8892a0) — 日志/辅助标签
  - text-warn (#ffc107) — 50-79%消耗警告
  - text-danger (#f44336) — ≥80%消耗危险
  - status-online (#4caf50) — 网络正常/成员在线
  - status-offline (#f44336) — 网络断开/成员离线
  - border-grid (#2a2a4a) — 单元格网格分隔线
  - bg-header (#12122a) — 药品列头/目标行头背景
```

### AC2: Tailwind 设计令牌 — 大厅色板
```
And 可使用大厅色板：
  - bg-lobby (#0d1117) — 大厅主背景
  - bg-card (#161b22) — 功能卡片背景
  - bg-card-hover (#1c2333) — 卡片悬浮
  - btn-primary (#238636) — 主操作按钮
  - btn-primary-hover (#2ea043) — 按钮悬浮
  - bg-input (#0d1117) — 表单输入背景
  - border-input (#30363d) — 表单输入边框
  - border-focus (#58a6ff) — 输入聚焦
```

### AC3: Tailwind 设计令牌 — 间距
```
And 可使用间距令牌：
  - cell-size (64px) — 标准模式单元格宽度
  - cell-size-compact (48px) — 紧凑模式单元格宽度
  - target-col-width (80px) — 左侧目标列宽度
  - status-bar-height (48px) — 顶部状态栏高度
  - control-bar-height (64px) — 底部控制栏高度
  - undo-hotzone (16px) — 撤销热区尺寸
```

### AC4: Tailwind 设计令牌 — 动效持续时间
```
And 可使用动效令牌：
  - duration-flash (150ms) — 自己+1操作高亮
  - duration-sync (250ms) — 队友操作数字跳动
  - duration-mask-in (80ms) — 断线遮罩覆盖
  - duration-mask-out (350ms) — 重连遮罩消失
```

### AC5: 字体排版系统
```
Given 字体排版系统配置完成（UX-DR18）
When 各组件渲染文字
Then 使用系统字体栈（Microsoft YaHei 等）
And 网格数字 20px/16px semibold + tabular-nums
And 列头 13px medium
And 日志 12px normal #8892a0
And 4px 基数间距系统
```

### AC6: 战斗面板三段布局骨架
```
Given 战斗面板页面骨架搭建完成
When 用户进入房间
Then 页面呈三段布局：
  - 顶部 StatusBar 区域（48px/32px）
  - 中部网格主体区（核心高占比）
  - 底部 ControlBar 区域（64px）
```

### AC7: 标准模式布局 (≥800px)
```
And 标准模式（≥800px）完整展示三段
```

### AC8: 紧凑模式布局 (400-799px)
```
And 紧凑模式（400-799px）：
  - StatusBar 缩至 32px
  - ControlBar 隐藏
  - 背景半透明 rgba(26,26,46,0.95)（UX-DR2）
```

## Tasks / Subtasks

- [x] Task 1: 配置 Tailwind 4 设计令牌系统 (AC: #1, #2, #3, #4, #5)
  - [x] 1.1 在 global.css 中使用 `@theme` 指令定义战术色板 12 色
  - [x] 1.2 在 global.css 中使用 `@theme` 指令定义大厅色板 8 色
  - [x] 1.3 在 global.css 中定义间距令牌（CSS 自定义属性）
  - [x] 1.4 在 global.css 中定义动效持续时间令牌（CSS 自定义属性）
  - [x] 1.5 配置字体排版系统（系统字体栈 + tabular-nums 工具类）
  - [x] 1.6 在 global.css 中定义 800px 自定义断点（覆盖 Tailwind 4 默认 md）
- [x] Task 2: 搭建 BattlePage.vue 三段布局骨架 (AC: #6, #7, #8)
  - [x] 2.1 重写 BattlePage.vue 为 flex-col 全屏布局容器
  - [x] 2.2 创建 StatusBar.vue 占位组件（标准 48px / 紧凑 32px）
  - [x] 2.3 创建 DrugGrid.vue 主体占位（flex-1 弹性填充）
  - [x] 2.4 创建 ControlBar.vue 占位组件（64px 高，紧凑模式 v-if 隐藏）
  - [x] 2.5 实现标准/紧凑模式响应式切换（800px 断点）
  - [x] 2.6 紧凑模式下背景色切换为半透明 rgba(26,26,46,0.95)
- [x] Task 3: 路由集成验证 (AC: #6)
  - [x] 3.1 打开 `packages/client/src/renderer/src/router/index.ts`
  - [x] 3.2 确认 `/battle` 路由的 `component` 指向 `features/drug-grid/BattlePage.vue`（当前已配置，但必须验证重写后 import 路径未断裂）
  - [x] 3.3 确认 `beforeEnter` 守卫仍正常调用 `configStore.fetchDictionaryWithTimeout(2000)`
- [x] Task 4: 编写测试验证 (AC: #1-#8)
  - [x] 4.1 Vitest 测试：验证 BattlePage 三段布局渲染
  - [x] 4.2 Vitest 测试：验证标准/紧凑模式条件渲染逻辑
  - [x] 4.3 手动验证：Tailwind 类名可用性（bg-tactical, text-data 等）

## Dev Notes

### 关键技术决策：Tailwind CSS 4.x @theme 配置

**项目使用 Tailwind CSS 4.2.1**，采用零配置模式（无 tailwind.config.js）。所有自定义令牌必须通过 CSS `@theme` 指令在 `global.css` 中定义。

**Tailwind 4 的 @theme 语法（完整参考实现）：**
```css
@import "tailwindcss";

@theme {
  /* ============================================================
   * 🚨 最高优先级：覆盖默认断点 (768px -> 800px)
   * UX 规范硬性要求 800px 作为标准/紧凑模式分界线
   * 此定义使所有 md: 前缀在 ≥800px 时生效
   * ============================================================ */
  --breakpoint-md: 800px;

  /* 战术面板色板 (12色) — 自动生成 bg-{name}, text-{name}, border-{name} */
  --color-tactical: #1a1a2e;
  --color-cell: #16213e;
  --color-cell-hover: #0f3460;
  --color-cell-flash: #e94560;
  --color-data: #e0e0e0;
  --color-secondary: #8892a0;
  --color-warn: #ffc107;
  --color-danger: #f44336;
  --color-online: #4caf50;
  --color-offline: #f44336;
  --color-grid: #2a2a4a;
  --color-header: #12122a;

  /* 大厅色板 (8色) */
  --color-lobby: #0d1117;
  --color-card: #161b22;
  --color-card-hover: #1c2333;
  --color-primary: #238636;
  --color-primary-hover: #2ea043;
  --color-input: #0d1117;
  --color-input-border: #30363d;
  --color-focus: #58a6ff;

  /* 字体族 */
  --font-sans: 'Microsoft YaHei', 'PingFang SC', 'Helvetica Neue', Arial, sans-serif;
}
```

**关键注意事项：**
- `--breakpoint-md: 800px` **必须放在 @theme 块最前面** — 这是本故事的核心约束，覆盖 Tailwind 4 默认的 768px
- `--color-*` 自动注册为颜色工具类（`bg-tactical`, `text-data`, `border-grid` 等）
- 间距和动效令牌用普通 CSS 自定义属性在 `@layer base` 中定义（`--cell-size` 等），组件中通过 `var(--cell-size)` 引用
- **不要创建 tailwind.config.js** — 项目已确立 Tailwind 4 零配置模式

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/client/src/renderer/src/shared/styles/global.css` | 添加 @theme 令牌定义 + CSS 自定义属性 |
| **重写** | `packages/client/src/renderer/src/features/drug-grid/BattlePage.vue` | 从占位改为三段布局骨架 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/StatusBar.vue` | 顶部状态栏占位组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` | 底部控制栏占位组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` | 网格主体占位组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/BattlePage.test.ts` | 布局测试 |

### 组件架构（本故事范围）

```
BattlePage.vue (flex-col h-screen 全屏容器)
├── StatusBar.vue (顶部，标准48px/紧凑32px，占位)
├── DrugGrid.vue (中部，flex-1 弹性填充，占位)
└── ControlBar.vue (底部，64px，紧凑模式 v-if 隐藏，占位)
```

### 响应式模式实现方案

**使用 Tailwind 4 断点前缀（md: = 800px）：**
- 紧凑模式：默认样式（<800px）
- 标准模式：`md:` 前缀样式（≥800px）

**BattlePage.vue 完整骨架（必须严格照抄的响应式契约）：**
```vue
<template>
  <div class="flex flex-col h-screen overflow-hidden bg-tactical/95 md:bg-tactical text-data motion-reduce:transition-none">

    <StatusBar class="shrink-0 h-8 md:h-12 transition-all" />

    <main class="flex-1 overflow-hidden relative">
      <DrugGrid />
    </main>

    <!-- 🚨 紧凑模式(<800px)必须隐藏，标准模式(≥800px)显示为 flex -->
    <ControlBar class="shrink-0 h-16 hidden md:flex" />
  </div>
</template>
```

**响应式类名契约解析（不可删减）：**
- `bg-tactical/95 md:bg-tactical` — 紧凑半透明 → 标准不透明（Tailwind 4 opacity modifier 生成 rgba(26,26,46,0.95)）
- `text-data` — 全局默认文字颜色 #e0e0e0
- `motion-reduce:transition-none` — prefers-reduced-motion 降级
- `shrink-0` — 防止 StatusBar/ControlBar 被 flex 压缩
- `h-8 md:h-12` — StatusBar 紧凑 32px / 标准 48px
- `h-16` — ControlBar 固定 64px
- `hidden md:flex` — ControlBar 紧凑模式完全隐藏，标准模式以 flex 布局显示
- `flex-1 overflow-hidden relative` — DrugGrid 主区弹性填充 + 溢出裁剪 + 相对定位（为 NetworkOverlay 绝对定位做准备）

### 已存在代码须知

1. **BattlePage.vue** 目前是占位组件，直接重写即可
2. **GridHeader.vue** 已存在（Story 4.3 创建），含 intersection-filter 逻辑 — **不要修改**
3. **drugGrid store** (`stores/drugGrid.ts`) 已存在但只有 `gridData` ref — 本故事**不修改**
4. **room store** (`stores/room.ts`) 有 `connectionStatus` ref — StatusBar 将来会读取
5. **路由** `/battle` 已在 `router/index.ts` 注册，含 `beforeEnter` 守卫 — **不要修改逻辑，但必须验证重写 BattlePage.vue 后 lazy import 路径 `() => import('@/features/drug-grid/BattlePage.vue')` 仍然正确**

### 字体排版系统实现

```css
@theme {
  --font-sans: 'Microsoft YaHei', 'PingFang SC', 'Helvetica Neue', Arial, sans-serif;
}

/* tabular-nums 工具类（Tailwind 4 已内置 tabular-nums，直接使用） */
/* 网格数字：text-xl md:text-[20px] font-semibold tabular-nums */
/* 列头：text-[13px] font-medium */
/* 日志：text-xs text-secondary */
```

### 间距与动效令牌实现

由于 Tailwind 4 的 `@theme` 对自定义属性有命名约束，间距和动效令牌使用标准 CSS 自定义属性在 `@layer base` 中定义：

```css
@layer base {
  :root {
    --cell-size: 64px;
    --cell-size-compact: 48px;
    --target-col-width: 80px;
    --status-bar-height: 48px;
    --control-bar-height: 64px;
    --undo-hotzone: 16px;

    --duration-flash: 150ms;
    --duration-sync: 250ms;
    --duration-mask-in: 80ms;
    --duration-mask-out: 350ms;
  }
}
```

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 创建 tailwind.config.js | **禁止** — 项目使用 Tailwind 4 零配置模式，用 @theme CSS 指令 |
| 修改 GridHeader.vue | **禁止** — Story 4.3 产物，本故事不涉及 |
| 修改 router/index.ts | **禁止修改逻辑** — 但**必须验证** `/battle` 路由指向重写后的 BattlePage.vue 且 import 路径未断裂 |
| 修改 drugGrid store | **禁止** — Store 扩展在 Story 5.2 进行 |
| 引入 element-plus / UI 库 | **禁止** — 客户端纯 Tailwind，零 UI 库 |
| 引入 @vueuse/core | **禁止** — 已确立不依赖此库（Story 4.2 教训） |
| 使用内联 style 硬编码颜色 | **禁止** — 所有颜色必须通过令牌类名引用 |
| md 断点使用默认 768px | **必须**覆盖为 800px — UX 规范明确要求 |
| 忘记 prefers-reduced-motion | 本故事无动效，但布局过渡应加 `motion-reduce:transition-none` |

### 测试策略

**Vitest + @vue/test-utils：**
- BattlePage.test.ts：验证 StatusBar、DrugGrid、ControlBar 子组件渲染
- 验证 ControlBar 在窄视口下的条件渲染逻辑（通过 props 或响应式状态模拟）
- 测试文件放在同目录：`features/drug-grid/BattlePage.test.ts`

**注意：** Tailwind 类名的实际 CSS 生效无法在 JSDOM 中测试（无实际 CSS 渲染）。验证策略：
- 组件渲染测试：确认 DOM 结构和类名存在
- 手动验证：运行 `pnpm dev:client` 确认视觉效果

### Project Structure Notes

- 所有新组件放在 `packages/client/src/renderer/src/features/drug-grid/` 目录
- 遵循 PascalCase.vue 命名（StatusBar.vue, ControlBar.vue, DrugGrid.vue）
- 测试文件同目录并排（BattlePage.test.ts）
- 共享样式仅修改 `shared/styles/global.css`

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Epic 5 Story 5.1]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # UX-DR1 设计令牌系统]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # UX-DR2 响应式断点系统]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md # UX-DR18 字体排版系统]
- [Source: _bmad-output/planning-artifacts/architecture.md # 客户端 Vue 组件结构]
- [Source: _bmad-output/planning-artifacts/architecture.md # Pinia Store 隔离策略]
- [Source: _bmad-output/implementation-artifacts/4-3-default-template-and-custom-visibility.md # GridHeader.vue 已存在]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无异常。测试首次运行需从 packages/client 目录执行（vitest.config.ts 含 vue 插件配置）。

### Completion Notes List

- Task 1: 在 global.css 中通过 @theme 指令定义完整设计令牌系统：战术色板 12 色、大厅色板 8 色、--breakpoint-md: 800px 覆盖默认断点、--font-sans 系统字体栈。间距和动效令牌通过 @layer base 的 :root CSS 自定义属性定义。
- Task 2: 重写 BattlePage.vue 为 flex-col h-screen 三段布局，创建 StatusBar.vue（header, h-8/md:h-12）、DrugGrid.vue（flex-1 主区）、ControlBar.vue（footer, h-16 hidden md:flex）三个占位组件。响应式切换通过 md: 前缀（800px）实现，紧凑模式使用 bg-tactical/95 半透明背景。
- Task 3: 验证 /battle 路由 lazy import 路径 `@/features/drug-grid/BattlePage.vue` 在重写后未断裂，beforeEnter 守卫 fetchDictionaryWithTimeout 逻辑完整。路由文件未修改。
- Task 4: 创建 BattlePage.test.ts，9 个测试覆盖三段布局渲染、flex-col 布局类名、响应式背景类名、text-data 默认颜色、motion-reduce 无障碍、组件层级顺序（HEADER > MAIN > FOOTER）。全套 170 个测试通过，零回归。

### File List

| 操作 | 文件路径 |
|------|---------|
| 修改 | packages/client/src/renderer/src/shared/styles/global.css |
| 重写 | packages/client/src/renderer/src/features/drug-grid/BattlePage.vue |
| 新建 | packages/client/src/renderer/src/features/drug-grid/StatusBar.vue |
| 新建 | packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue |
| 新建 | packages/client/src/renderer/src/features/drug-grid/ControlBar.vue |
| 新建 | packages/client/src/renderer/src/features/drug-grid/BattlePage.test.ts |

### Change Log

- 2026-03-19: Story 5.1 实现完成 — Tailwind 4 设计令牌系统 + 战斗面板三段布局骨架 + 9 个测试
