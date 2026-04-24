# Story 5.3: 网格单元格交互与动效系统

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 房间内的玩家,
I want 通过左键 +1、Shift+左键 -1 快速记录药品消耗，并通过动效和颜色变化获得清晰反馈,
So that 我可以在紧张的 PK 中快速、准确地操作，同时一眼识别高危目标。

## Acceptance Criteria (AC)

### AC1: GridCell 视觉状态体系
```
Given GridCell.vue 渲染（UX-DR3）
When 格子处于默认状态
Then 显示当前计数数字（tabular-nums 等宽渲染），背景 bg-cell(#16213e)
And 支持 6 种视觉状态：default / hover / self-flash / sync-pulse / warn / danger / disabled
```

### AC2: 左键点击 +1 操作
```
Given 用户鼠标左键点击某格子
When 触发 +1 操作
Then 立即播放 150ms 亮色闪烁动效（bg-cell-flash #e94560）作为操作反馈（前台意识确认感）
And 同时发送 socket.emit('drug:increment', { roomId, targetIndex, drugKey, delta: +1 })
And 数字不做本地乐观更新，等待服务端广播 drug:updated 后才更新显示值（服务端权威模式）
```

### AC3: Shift+左键 -1 操作
```
Given 用户 Shift+左键点击某格子
When 触发 -1 操作
Then 播放暗色反馈动效
And 发送 drug:increment delta: -1
And 若服务端计算后值为 0，不允许低于 0
```

### AC4: 右下角隐藏减号热区
```
Given 格子右下角 16×16 隐藏减号热区
When 鼠标悬浮该格子
Then 热区透明度从 0 变为 1.0，背景色变为浅灰
And 点击该热区触发 -1 操作
```

### AC5: 队友操作动效（sync-pulse）
```
Given 收到队友的 drug:updated 广播（非自己的操作）
When drugGrid Store 更新某格数据
Then 播放 250ms 柔和暗色微闪动效（背景微亮 10%）
And 与自己操作的 150ms 亮色闪烁形成认知分离（潜意识边缘感知）
```

### AC6: 阈值变色系统
```
Given 阈值变色系统（UX-DR21）
When 某格数字相对于药品总量达到警戒百分比
Then 常规态文字白色 #e0e0e0、50-79% 黄色警告 #ffc107、≥80% 红色危险 #f44336
And 让指挥一眼扫过即可识别高危目标
```

### AC7: prefers-reduced-motion 降级
```
Given 用户开启了 prefers-reduced-motion
When 任何动效触发
Then 降级为即时变色，无动画过渡
```

## Tasks / Subtasks

- [x] Task 1: 扩展 drugGrid Store — 动效元数据与 drug:updated 事件处理 (AC: #1, #5)
  - [x] 1.1 新增 `cellAnimations: Record<string, { type: 'self-flash' | 'sync-pulse', ts: number }>` ref，记录每格当前动效状态
  - [x] 1.2 新增 `applyServerUpdate(targetIndex, drugKey, newValue, operatorUsername)` action：以 newValue 覆写 gridData[key]，同时写入 cellAnimations 标记动效类型（对比 operatorUsername 与当前用户名区分 self/sync）
  - [x] 1.3 新增 `triggerSelfFlash(targetIndex, drugKey)` action：写入 cellAnimations 标记 self-flash（点击时立即调用，不等服务端响应）
  - [x] 1.4 新增 `clearAnimation(targetIndex, drugKey)` action：动效播放完毕后由组件调用清除

- [x] Task 2: 扩展 useWebSocket — 监听 drug:updated 广播 (AC: #2, #5)
  - [x] 2.1 在 socket 连接成功后注册 `SOCKET_EVENTS.DRUG_UPDATED` 监听器
  - [x] 2.2 回调中调用 `drugGridStore.applyServerUpdate(targetIndex, drugKey, newValue, operatorUsername)`
  - [x] 2.3 确保监听器在 socket 断开/重连时正确重新注册

- [x] Task 3: 升级 GridCell.vue — 交互与动效 (AC: #1, #2, #3, #4, #5, #6, #7)
  - [x] 3.1 添加 click 事件处理器：左键 → emit drug:increment delta:+1 + triggerSelfFlash；Shift+左键 → emit drug:increment delta:-1 + 暗色反馈
  - [x] 3.2 添加右下角 16×16 隐藏减号热区 `<div>` — opacity-0 hover 时 opacity-100，点击触发 -1
  - [x] 3.3 实现 6 种视觉状态的 CSS 类切换（通过 computed 动态 class binding）
  - [x] 3.4 实现阈值变色：computed 基于 `value / drugMaxQuantity` 百分比切换 text-data / text-warn / text-danger
  - [x] 3.5 添加 self-flash / sync-pulse 动效 CSS（@keyframes 或 Tailwind animate-*）
  - [x] 3.6 使用 `motion-safe:` 前缀包裹所有动画类，`motion-reduce:` 降级为即时变色
  - [x] 3.7 disabled 状态下 pointer-events-none + opacity-50（断线时由父组件控制）

- [x] Task 4: 在 global.css 中添加动效 @keyframes (AC: #1, #5)
  - [x] 4.1 `@keyframes cell-self-flash`：从 bg-cell-flash(#e94560) 渐变回 bg-cell(#16213e)，duration 150ms
  - [x] 4.2 `@keyframes cell-sync-pulse`：从 brightness(1.1) 渐变回 brightness(1.0)，duration 250ms

- [x] Task 5: 编写测试 (AC: #1-#7)
  - [x] 5.1 drugGrid store 测试：applyServerUpdate 正确覆写值 + 写入动效标记；triggerSelfFlash 正确标记
  - [x] 5.2 GridCell.vue 交互测试：click 触发 +1 emit；shift+click 触发 -1 emit；热区 click 触发 -1
  - [x] 5.3 GridCell.vue 视觉状态测试：阈值变色 class 切换；动效 class 应用与清除
  - [x] 5.4 useWebSocket drug:updated 监听器测试（mock socket）

## Dev Notes

### 前置依赖：Story 5.1 + 5.2 必须先完成

本故事假定已实现：
- **Story 5.1**：Tailwind 设计令牌（bg-cell, bg-cell-flash, text-warn, text-danger 等颜色变量；--duration-flash: 150ms, --duration-sync: 250ms 动效时长；--undo-hotzone: 16px 热区尺寸）
- **Story 5.2**：GridCell.vue（只读显示）、DrugGrid.vue（完整网格容器）、GridTargetRow.vue、drugGrid Store（gridData/rowTotal/colTotal/initGrid）、configStore.activeDrugColumns

### 关键架构决策

#### 1. 服务端权威模式 — 零乐观更新

**绝对禁止本地乐观更新 gridData！** 数据流严格如下：

```
用户点击 GridCell
  → 立即播放 self-flash 动效（纯视觉反馈，不改 gridData）
  → socket.emit(DRUG_INCREMENT, { roomId, targetIndex, drugKey, delta })
  → 等待服务端处理
  → 服务端广播 drug:updated { targetIndex, drugKey, newValue, operatorUsername, timestamp }
  → useWebSocket 监听器调用 drugGridStore.applyServerUpdate()
  → gridData 更新 → GridCell computed 重算 → 数字变化
```

**不写任何 `gridData[key] = value` 的逻辑在点击处理器中！** 数字更新 100% 由 `applyServerUpdate` 完成。

#### 2. 动效状态管理

在 drugGrid Store 中新增 `cellAnimations` ref 追踪每格的动效状态：

```typescript
// drugGrid.ts 新增
const cellAnimations = ref<Record<string, { type: 'self-flash' | 'sync-pulse', ts: number }>>({})

function triggerSelfFlash(targetIndex: number, drugKey: string) {
  const key = `${targetIndex}:${drugKey}`
  cellAnimations.value[key] = { type: 'self-flash', ts: Date.now() }
}

function applyServerUpdate(targetIndex: number, drugKey: string, newValue: number, operatorUsername: string) {
  const key = `${targetIndex}:${drugKey}`
  gridData.value[key] = newValue

  // 区分自己操作 vs 队友操作
  const currentUser = useAuthStore().username
  if (operatorUsername !== currentUser) {
    cellAnimations.value[key] = { type: 'sync-pulse', ts: Date.now() }
  }
  // 自己操作时不覆写 cellAnimations（self-flash 已在 click 时触发）
}

function clearAnimation(targetIndex: number, drugKey: string) {
  const key = `${targetIndex}:${drugKey}`
  delete cellAnimations.value[key]
}
```

**在 GridCell.vue 中消费动效状态（含狂点防御）：**

```typescript
// GridCell.vue 内部
const animState = computed(() => store.cellAnimations[`${props.targetIndex}:${props.drugKey}`])
const animClass = ref('')
let animTimer: number | null = null // 🚨 必须持有定时器句柄，防止狂点时定时器重叠

// watch animState 变化 → 添加动效 class → setTimeout 清除
watch(animState, (state) => {
  if (!state) return

  // 🚨 核心防御：狂点时清除上一个未完成的清理定时器，重新计时
  // 若不清除，旧定时器会提前清除新动效，导致视觉"抽搐"
  if (animTimer !== null) window.clearTimeout(animTimer)

  animClass.value = state.type
  const duration = state.type === 'self-flash' ? 150 : 250

  animTimer = window.setTimeout(() => {
    animClass.value = ''
    store.clearAnimation(props.targetIndex, props.drugKey)
    animTimer = null
  }, duration)
}, { deep: true })
```

**狂点场景说明**：玩家在激烈 PK 中可能 50ms 内连点 2-3 次同一格。若不清除旧定时器，第 N-1 次的 setTimeout 会在第 N 次动效播放到一半时提前清除，导致闪烁异常。`clearTimeout` 确保每次点击都获得完整的动效周期。

#### 3. Socket Emit 模式

跟随现有代码模式（参考 useWebSocket.ts 中 PING_LATENCY、ROOM_LEAVE 的 emit 方式）：

```typescript
// GridCell.vue 中获取 socket 和 roomId
import { useWebSocketStore } from '@/stores/webSocket' // 或 composable
import { useRoomStore } from '@/stores/room'
import { SOCKET_EVENTS } from '@drug-tracker/shared'

const roomStore = useRoomStore()

function handleClick(event: MouseEvent) {
  const delta = event.shiftKey ? -1 : 1
  // 1. 立即播放动效
  drugGridStore.triggerSelfFlash(props.targetIndex, props.drugKey)
  // 2. 发送给服务端
  socket.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    drugKey: props.drugKey,
    delta,
  })
}
```

**注意**：需要确认 socket 实例的获取方式。当前 `useWebSocket.ts` 是 composable，socket 为 `shallowRef`。GridCell 可以通过 `inject` 或直接导入 composable 获取。查看现有代码确认最佳方式。

#### 4. 阈值变色逻辑

**"药品总量"的定义**：当前 `DrugConfig { key, name, category, sortOrder }` 没有 `maxQuantity` 字段。梦幻西游中每种药品的标准携带量因药品类型而异。

**实现方案 — 在 configStore 中新增药品上限映射：**

```typescript
// stores/config.ts 新增
const DRUG_MAX_QUANTITY: Record<string, number> = {
  dajin: 10,     // 大金
  jiuzhuan: 10,  // 九转
  wulong: 10,    // 五龙
  shexie: 10,    // 蛇蝎
  wuhun: 10,     // 五魂
  lingbao: 10,   // 灵宝
}
// 默认值 10，可后续改为可配置

function getDrugMaxQuantity(drugKey: string): number {
  return DRUG_MAX_QUANTITY[drugKey] ?? 10
}
```

**GridCell 中的阈值计算：**

```typescript
const thresholdClass = computed(() => {
  if (value.value === 0) return 'text-data'
  const max = configStore.getDrugMaxQuantity(props.drugKey)
  const pct = (value.value / max) * 100
  if (pct >= 80) return 'text-danger'  // #f44336
  if (pct >= 50) return 'text-warn'    // #ffc107
  return 'text-data'                    // #e0e0e0
})
```

#### 5. 右下角隐藏减号热区

```vue
<!-- GridCell.vue 内部 -->
<template>
  <div class="relative group select-none ..." @click="handleClick">
    {{ value }}
    <!-- 隐藏减号热区 -->
    <div
      class="absolute bottom-0 right-0 flex items-center justify-center
             opacity-0 group-hover:opacity-100 transition-opacity
             bg-gray-500/50 rounded-tl text-xs cursor-pointer"
      :style="{ width: 'var(--undo-hotzone)', height: 'var(--undo-hotzone)' }"
      @click.stop="handleDecrement"
    >
      −
    </div>
  </div>
</template>
```

**注意**：需要给 GridCell 外层 div 加 `group` class 以支持 `group-hover:`。热区的 `@click.stop` 阻止冒泡到父级的 click 事件。

**`select-none` 强制要求**：GridCell 根节点**必须**包含 Tailwind `select-none` 类。在浏览器/Electron 中，连续快速点击（双击/三击）或 Shift+点击会触发文本选中（Text Selection），导致格子数字被蓝色高亮选中，严重影响操作体验，且后续点击可能被解释为"拖拽文本"而失效。`select-none`（即 `user-select: none`）彻底阻断此行为。

#### 6. CSS 动效实现

在 `global.css` 中添加：

```css
/* 自操作亮色闪烁 — 150ms */
@keyframes cell-self-flash {
  from { background-color: var(--color-cell-flash); }
  to   { background-color: var(--color-cell); }
}

/* 队友操作柔和微闪 — 250ms */
@keyframes cell-sync-pulse {
  from { filter: brightness(1.1); }
  to   { filter: brightness(1.0); }
}

/* Tailwind @theme 扩展或 @utility */
.animate-self-flash {
  animation: cell-self-flash var(--duration-flash) ease-out;
}

.animate-sync-pulse {
  animation: cell-sync-pulse var(--duration-sync) ease-out;
}
```

使用 `motion-safe:` 前缀确保无障碍兼容：

```vue
<div :class="[
  'motion-safe:' + animClass,
  thresholdClass,
]">
```

或更直接地：在 `@media (prefers-reduced-motion: reduce)` 中禁用动画：

```css
@media (prefers-reduced-motion: reduce) {
  .animate-self-flash,
  .animate-sync-pulse {
    animation: none !important;
  }
}
```

**动效生命周期强制契约：**

**绝对禁止使用 CSS 的 `animationend` / `onAnimationEnd` 事件来清除动效类名！** 因为在 `prefers-reduced-motion` 模式下 CSS 动画会被 `animation: none !important` 禁用，`animationend` 事件将永远不触发，导致格子永远卡在动效状态（self-flash class 无法清除 → 格子永久变红）。必须严格使用上述 `setTimeout + clearTimeout` 的 JS 控制方案保证状态流转，该方案与 CSS 动画是否播放无关，时间到了 JS 一定会执行清除。

#### 7. useWebSocket 扩展 — drug:updated 监听

在现有 `useWebSocket.ts` 的 socket 事件注册区域添加：

```typescript
// useWebSocket.ts 内部，socket connect 回调中
socket.value.on(SOCKET_EVENTS.DRUG_UPDATED, (payload: {
  targetIndex: number
  drugKey: string
  newValue: number
  operatorUsername: string
  timestamp: number
}) => {
  drugGridStore.applyServerUpdate(
    payload.targetIndex,
    payload.drugKey,
    payload.newValue,
    payload.operatorUsername
  )
})
```

**跟随现有模式**：参考 `ROOM_DISSOLVED` 和 `MEMBER_KICKED` 的监听器注册位置和方式。

### 现有代码与复用

| 组件/模块 | 状态 | 本故事操作 |
|-----------|------|-----------|
| `GridCell.vue` | Story 5.2 已创建（只读显示） | **升级**：添加 click 交互、动效、阈值变色、热区 |
| `drugGrid.ts` Store | 已有 gridData/rowTotal/colTotal/initGrid | **扩展**：新增 cellAnimations、applyServerUpdate、triggerSelfFlash、clearAnimation |
| `useWebSocket.ts` | 已有 socket 连接、断线重连、ROOM_DISSOLVED/MEMBER_KICKED 监听 | **扩展**：新增 DRUG_UPDATED 监听器 |
| `config.ts` Store | 已有 activeDrugColumns / currentTemplate | **扩展**：新增 getDrugMaxQuantity 或 DRUG_MAX_QUANTITY 常量 |
| `global.css` | 已有设计令牌（颜色/间距/动效时长） | **扩展**：新增 @keyframes cell-self-flash / cell-sync-pulse |
| `DrugGrid.vue` | Story 5.2 完整网格容器 | **不修改** |
| `GridTargetRow.vue` | Story 5.2 已创建 | **不修改** |
| `SOCKET_EVENTS` | `@drug-tracker/shared` 已定义 DRUG_INCREMENT / DRUG_UPDATED | 直接使用，不修改 |
| `DrugIncrementPayload` | `@drug-tracker/shared` 已定义 `{ targetIndex, drugKey, delta: 1\|-1 }` | 直接使用 |
| `useAuthStore` 或认证状态 | 已有用户认证 | 获取 `username` 用于区分 self/sync 动效 |
| `useRoomStore` | 已有 roomId | 获取 `roomId` 用于 socket emit |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/client/src/renderer/src/features/drug-grid/GridCell.vue` | 从只读升级为完整交互组件（click handler、动效、阈值变色、减号热区） |
| **修改** | `packages/client/src/renderer/src/stores/drugGrid.ts` | 新增 cellAnimations ref + applyServerUpdate / triggerSelfFlash / clearAnimation actions |
| **修改** | `packages/client/src/renderer/src/shared/composables/useWebSocket.ts` | 新增 DRUG_UPDATED 监听器 |
| **修改** | `packages/client/src/renderer/src/stores/config.ts` | 新增 getDrugMaxQuantity 或 DRUG_MAX_QUANTITY 常量映射 |
| **修改** | `packages/client/src/renderer/src/shared/styles/global.css` | 新增 @keyframes cell-self-flash / cell-sync-pulse + .animate-* 类 + reduced-motion 降级 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/GridCell.test.ts` | GridCell 交互与视觉状态测试 |
| **更新** | `packages/client/src/renderer/src/stores/drugGrid.test.ts` | 补充 applyServerUpdate / triggerSelfFlash / clearAnimation 测试用例 |

### 组件架构（升级后的 GridCell）

```
GridCell.vue (group relative, overflow-hidden)
├── [value-display] 数字显示区（tabular-nums, 阈值变色 class）
├── [animation-layer] 动效层（absolute inset-0, 通过 animClass 控制）
└── [minus-hotzone] 减号热区（absolute bottom-0 right-0, 16×16, opacity-0 → group-hover:opacity-100）
```

### 响应式策略

- GridCell 的基础交互在标准和紧凑模式下一致
- 尺寸差异由 CSS 变量 `--cell-size` / `--cell-size-compact` 自动处理（Story 5.2 已实现）
- 动效参数不因模式而异

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 在 click handler 中直接修改 gridData（乐观更新） | **绝对禁止** — 点击只做 emit + self-flash，gridData 只由 applyServerUpdate 修改 |
| 在模板 v-for 中调用返回 computed 的 store 工厂函数 | **禁止** — 5.2 已确立的规则继续遵循。所有 computed 在 `<script setup>` 中创建 |
| 在 GridCell 中引入新依赖（@vueuse/core 等） | **禁止** — 使用 Vue 原生 API（ref, computed, watch, onMounted） |
| 把动效 class 写成 Tailwind JIT 动态拼接 | **禁止** — Tailwind 不支持动态类名。使用完整的 class 名（`animate-self-flash`） |
| 忘记 @click.stop 在减号热区上 | **必须** — 否则 -1 操作会冒泡到父级的 click 触发 +1 |
| 用 setInterval 做动效计时 | **禁止** — 用 setTimeout + clearTimeout，绝不用 setInterval |
| 狂点时旧定时器提前清除新动效导致视觉抽搐 | **必须** — 每次触发动效前 `clearTimeout(animTimer)` 清除旧定时器，保证每次点击获得完整动效周期 |
| 忘记清除动效状态导致格子一直闪 | **必须** — 动效结束后由 setTimeout 调用 clearAnimation。**绝对禁止**用 CSS `animationend` 事件替代（reduced-motion 下永不触发） |
| GridCell 未添加 select-none 导致文本选中 | **必须** — 根节点加 `select-none`。连续快速点击和 Shift+点击会触发浏览器文本选中行为，严重破坏操作体验 |
| 在 Store 中 import useAuthStore 导致循环依赖 | **注意** — 如有循环依赖风险，改为 applyServerUpdate 接收 isSelf 参数由调用方判断 |
| 阈值变色使用 colTotal（列总和）而非固定上限 | **注意** — 应使用药品固定上限（默认 10），非动态列总和。colTotal 会随消耗变化导致百分比波动 |
| 动效和阈值变色冲突（闪烁时颜色覆盖） | **注意** — 动效控制 background，阈值控制 text color，互不干扰 |
| 引入 UI 组件库 | **禁止** — 纯 Tailwind 实现 |
| 创建 tailwind.config.js | **禁止** — Tailwind 4 零配置，用 @theme CSS |
| 修改路由或页面布局 | **禁止** — 5.1/5.2 已就绪 |
| 修改 gridData 类型（保持 Record<string, number>） | **禁止** |
| 修改 gridData 键格式（保持 `${targetIndex}:${drugKey}`） | **禁止** |

### 测试策略

**Vitest + @vue/test-utils：**

1. **drugGrid.test.ts 新增用例**（Store 逻辑测试）：
   - `applyServerUpdate` 正确覆写 gridData 对应键的值
   - `applyServerUpdate` 自己操作不覆写 cellAnimations（self-flash 保持）
   - `applyServerUpdate` 队友操作写入 sync-pulse 到 cellAnimations
   - `triggerSelfFlash` 正确写入 cellAnimations
   - `clearAnimation` 正确删除 cellAnimations 条目

2. **GridCell.test.ts 新建**（组件交互测试）：
   - click 事件触发 socket emit（验证 payload 结构）
   - shift+click 事件触发 delta: -1
   - 减号热区 click 触发 delta: -1 且不冒泡
   - 阈值变色：value=0 → text-data；value=5 → text-warn；value=8 → text-danger（假设 max=10）
   - 动效 class 应用：animState 为 self-flash → 组件有 animate-self-flash class
   - 动效 class 超时后清除
   - **狂点防御**：连续快速触发两次 self-flash，验证第一个定时器被清除、第二次动效完整播放
   - disabled 状态下 click 无响应
   - 根节点包含 `select-none` class（防止文本选中）

3. **useWebSocket 测试补充**（mock socket）：
   - DRUG_UPDATED 事件触发 applyServerUpdate 调用

**Mock 策略：**
- Mock `useRoomStore` 返回固定 roomId
- Mock `useAuthStore` 返回固定 username
- Mock socket.emit 为 vi.fn() 验证调用参数
- Mock drugGridStore 的 actions 验证调用
- 不测试 CSS 动画渲染效果（JSDOM 无 CSS 引擎）

**测试文件位置**：
- `packages/client/src/renderer/src/features/drug-grid/GridCell.test.ts`（新建）
- `packages/client/src/renderer/src/stores/drugGrid.test.ts`（更新）

### 与 Story 5.4（服务端同步引擎）的边界

- **本故事只实现客户端侧**：GridCell 交互 → socket.emit → 动效播放 → 接收 drug:updated → Store 更新
- 服务端 `drug:increment` handler + Redis HINCRBY + `drug:updated` 广播在 Story 5.4 实现
- 本故事完成后，功能需要 Story 5.4 一起部署才能端到端工作
- 开发/测试时可通过 mock socket 事件验证客户端逻辑

### 上一故事关键经验（来自 5.2 Dev Notes）

- **Mock 需返回真正的 Vue `computed()`** 而非 `{ get value() }` 普通对象，否则模板 ref 自动解包失败
- **测试需从 `packages/client` 目录执行**（vitest.config.ts 路径）
- **全局 188 测试通过**（截至 5.2 完成时），本故事不能引入回归
- `configStore.activeDrugColumns` 是唯一的药品列表来源，不要在组件中重复计算

### Project Structure Notes

- 所有修改文件在 `packages/client/src/renderer/src/` 下
- 组件在 `features/drug-grid/` 目录
- Store 在 `stores/` 目录
- Composable 在 `shared/composables/` 目录
- 样式在 `shared/styles/` 目录
- 遵循 PascalCase.vue 组件命名
- 测试文件与源文件同目录

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Epic 5 Story 5.3]
- [Source: _bmad-output/implementation-artifacts/5-2-drug-grid-rendering-and-statistics.md — GridCell/DrugGrid/Store 实现]
- [Source: _bmad-output/implementation-artifacts/5-1-tailwind-design-tokens-and-battle-panel-layout.md — 设计令牌系统]
- [Source: packages/client/src/renderer/src/features/drug-grid/GridCell.vue — 当前只读组件]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts — gridData/rowTotal/colTotal]
- [Source: packages/client/src/renderer/src/stores/config.ts — activeDrugColumns/currentTemplate]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts — socket 连接/监听器模式]
- [Source: packages/client/src/renderer/src/shared/styles/global.css — 设计令牌/颜色/动效时长]
- [Source: packages/shared/src/types/drug.ts — DrugConfig/DrugIncrementPayload/DrugTemplate]
- [Source: packages/shared/src/constants/socketEvents.ts — DRUG_INCREMENT/DRUG_UPDATED]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- DrugGrid.test.ts 和 GridTargetRow.test.ts 的 mock 需要补充 `cellAnimations`、`getDrugMaxQuantity`、`useRoomStore`、`useWebSocket` — 因 GridCell 升级后增加了依赖
- DrugGrid.test.ts 中 `cell.text()` 从 `toBe` 改为 `toContain` — 因 GridCell 新增减号热区文本内容
- GridCell.test.ts 狂点防御测试需要在 afterEach 中 `wrapper.unmount()` — 防止共享 ref 的 watcher 泄漏

### Completion Notes List

- ✅ Task 1: drugGrid Store 扩展完成 — 新增 CellAnimation 类型、cellAnimations ref、applyServerUpdate/triggerSelfFlash/clearAnimation actions。applyServerUpdate 通过对比 operatorUsername 与 authStore.user.username 区分 self/sync 动效
- ✅ Task 2: useWebSocket DRUG_UPDATED 监听器完成 — 在 connect() 内注册，断开时 removeAllListeners() 自动清除，重连时 connect 回调重新注册
- ✅ Task 3: GridCell.vue 从只读升级为完整交互组件 — click/shift+click 操作、16×16 减号热区（@click.stop 防冒泡）、阈值变色（text-data/text-warn/text-danger）、动效 class（setTimeout+clearTimeout 狂点防御）、disabled 状态（pointer-events-none + opacity-50）、select-none 防文本选中
- ✅ Task 4: global.css 新增 cell-self-flash（150ms 亮色闪烁）和 cell-sync-pulse（250ms 柔和微闪）@keyframes + .animate-* 类 + @media (prefers-reduced-motion: reduce) 降级
- ✅ Task 5: 全部测试编写完成并通过 — drugGrid store 11 个新测试（applyServerUpdate self/sync 区分、triggerSelfFlash、clearAnimation）、GridCell.vue 19 个测试（交互、阈值变色、动效、狂点防御、disabled、select-none）、useWebSocket 1 个新测试（DRUG_UPDATED 监听器）
- ✅ 全套回归测试 219 个通过，0 失败
- ✅ configStore 扩展 — 新增 DRUG_MAX_QUANTITY 映射和 getDrugMaxQuantity() 函数

### File List

- **修改** `drug-tracker/packages/client/src/renderer/src/stores/drugGrid.ts` — 新增 CellAnimation 类型导出、cellAnimations ref、applyServerUpdate/triggerSelfFlash/clearAnimation actions、initGrid 同时清理 cellAnimations
- **修改** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridCell.vue` — 从只读显示升级为完整交互组件（click handler、动效、阈值变色、减号热区、disabled 支持）
- **修改** `drug-tracker/packages/client/src/renderer/src/shared/composables/useWebSocket.ts` — 新增 DRUG_UPDATED 事件监听器
- **修改** `drug-tracker/packages/client/src/renderer/src/stores/config.ts` — 新增 DRUG_MAX_QUANTITY 映射和 getDrugMaxQuantity 函数
- **修改** `drug-tracker/packages/client/src/renderer/src/shared/styles/global.css` — 新增 @keyframes cell-self-flash/cell-sync-pulse + .animate-* 类 + prefers-reduced-motion 降级
- **新建** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridCell.test.ts` — GridCell 交互与视觉状态测试（19 个用例）
- **更新** `drug-tracker/packages/client/src/renderer/src/stores/drugGrid.test.ts` — 补充动效元数据测试用例（11 个新用例）
- **更新** `drug-tracker/packages/client/src/renderer/src/shared/composables/useWebSocket.test.ts` — 补充 DRUG_UPDATED 监听器测试（1 个新用例）
- **更新** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts` — 更新 mock 和断言以适配 GridCell 升级
- **更新** `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridTargetRow.test.ts` — 更新 mock 以适配 GridCell 升级
