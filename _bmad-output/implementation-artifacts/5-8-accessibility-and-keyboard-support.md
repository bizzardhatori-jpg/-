# Story 5.8: 无障碍与键盘操作支持

Status: review

## Story

As a 有无障碍需求的玩家,
I want 通过键盘操作记药面板并获得屏幕阅读器友好的体验,
So that 我不依赖鼠标也能完整使用所有功能。

## Acceptance Criteria (AC)

### AC1: GridCell ARIA 属性
```
Given 战斗面板所有格子
When DOM 渲染完成
Then 每个 GridCell 设置 role="button" + aria-label（如"目标一速 药品大金 当前值3。按 Enter 键加一，按 Shift 加 Enter 键减一。"）
And aria-label 随数值变化动态更新
And aria-label 包含操作指引，确保视障用户知晓所有可用键盘操作
```

### AC2: 键盘 Tab/Arrow 导航（Roving Tabindex 模式）
```
Given 用户使用键盘操作
When 按 Tab 键
Then 焦点进入网格，落在当前焦点格子上（整个网格仅此一个格子 tabindex="0"，其余为 -1）
And 再按一次 Tab 即可跳出整个网格，避免键盘陷阱
And 按 Arrow 键（上/下/左/右）在网格内方向性移动焦点
And 焦点所在格子显示明确的视觉聚焦环
And 鼠标点击任意格子后，composable 焦点坐标同步更新，后续 Arrow 键从点击位置出发
```

### AC3: 键盘 +1/-1 操作
```
Given 焦点在某个格子上
When 按 Enter 或 Space
Then 触发 +1 操作（等同鼠标左键）
And 按 Shift+Enter 触发 -1 操作（等同 Shift+左键）
```

### AC4: 操作日志 aria-live
```
Given 操作日志区域
When 新日志产生
Then 日志容器设置 aria-live="polite"，屏幕阅读器自动播报新增条目
```

### AC5: 网络状态 role="alert"
```
Given 网络状态变化
When 断线或重连
Then 状态变更文字设置 role="alert"，屏幕阅读器立即播报
```

### AC6: 色盲友好设计
```
Given 色盲友好设计
When 网络状态指示灯显示
Then 绿灯配合文字"实时同步中"、红灯配合文字"网络断开"，不单纯依赖颜色传达信息
```

### AC7: prefers-reduced-motion 全局降级
```
Given prefers-reduced-motion 全局降级
When 系统辅助功能启用减少动态效果
Then 所有 flash/pulse/fade 动效降级为即时状态切换（覆盖 5.1~5.7 所有动效场景）
```

## Tasks / Subtasks

- [x] Task 1: GridCell.vue 添加 ARIA 属性与键盘交互 (AC: #1, #3)
  - [x] 1.1 添加 `role="button"` + **Roving Tabindex**：`:tabindex="gridNav?.isFocused(targetIndex, colIndex) ? 0 : -1"`。整个网格中仅当前焦点格子为 `tabindex="0"`，其余全部 `-1`，用户按一次 Tab 进入网格、一次 Tab 跳出网格，避免 50+ 格子的"键盘陷阱"
  - [x] 1.2 添加动态 `aria-label` computed：`目标${targetName} 药品${drugName} 当前值${value}。按 Enter 键加一，按 Shift 加 Enter 键减一。`（包含操作指引，确保视障用户知道所有可用操作）
  - [x] 1.3 新增 props：`targetName: string`、`drugName: string`（父组件传入可读名称）
  - [x] 1.4 添加 `@keydown.enter.prevent` 和 `@keydown.space.prevent` → 触发 +1（调用与鼠标点击相同的 `handleIncrement`）
  - [x] 1.5 添加 `@keydown.shift.enter.prevent` → 触发 -1（调用 `handleDecrement`）
  - [x] 1.6 添加焦点环样式：`focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-1 focus-visible:outline-none`
  - [x] 1.7 添加 `@focus="gridNav?.syncFocus(targetIndex, colIndex)"` — 鼠标点击格子时同步 composable 内部焦点坐标，防止鼠标点击后键盘方向键焦点瞬移回旧位置（Ghost Focus Desync）

- [x] Task 2: DrugGrid.vue 添加 ARIA grid 角色与 Arrow 键导航 (AC: #2)
  - [x] 2.1 DrugGrid 外层容器添加 `role="grid"` + `aria-label="药品消耗记录网格"`
  - [x] 2.2 顶部列头行添加 `role="row"`，各列头格子添加 `role="columnheader"`
  - [x] 2.3 创建 `useGridKeyboardNav.ts` composable 管理网格焦点。**参数必须为响应式 Getter**：`useGridKeyboardNav(rowCount: () => number, colCount: () => number)`，内部用 `rowCount()`/`colCount()` 获取实时值，防止药品列数动态变化时边界判断失效（闭包陷阱）
  - [x] 2.4 composable 内部维护 `focusRow`/`focusCol` 状态，监听 Arrow 键在网格内移动焦点；暴露 `syncFocus(row, col)` 方法供 GridCell @focus 事件调用，保持鼠标点击和键盘导航的焦点状态同步
  - [x] 2.5 Arrow 键边界处理：到达边缘时停留不循环
  - [x] 2.6 DrugGrid 通过 `provide('gridNav', ...)` 将导航状态下发给子组件

- [x] Task 3: GridTargetRow.vue 添加行角色 (AC: #2)
  - [x] 3.1 行容器添加 `role="row"`
  - [x] 3.2 目标称呼格子添加 `role="rowheader"`
  - [x] 3.3 向 GridCell 传递 `targetName` 和 `drugName` props

- [x] Task 4: GridHeader.vue 添加列头角色 (AC: #2)
  - [x] 4.1 列头行容器添加 `role="row"`
  - [x] 4.2 各药品列头添加 `role="columnheader"`

- [x] Task 5: OperationLog 添加 aria-live (AC: #4)
  - [x] 5.1 OperationLog.vue 最外层容器添加 `aria-live="polite"` + `aria-relevant="additions"`
  - [x] 5.2 OperationLog.vue 已被 Story 5.7 创建，直接修改

- [x] Task 6: 网络状态无障碍 (AC: #5, #6)
  - [x] 6.1 StatusBar.vue 中网络状态文字添加 `role="status"` + `aria-live="polite"`
  - [x] 6.2 断线时动态切换为 `role="alert"`（立即播报）
  - [x] 6.3 状态文字与颜色配合："实时同步中"（绿）/ "网络断开"（红）/ "重连中..."（黄）
  - [x] 6.4 NetworkOverlay.vue 已存在（Story 5.5），在遮罩文字区域添加 `role="alert"` + `aria-live="assertive"`

- [x] Task 7: prefers-reduced-motion 全局降级 (AC: #7)
  - [x] 7.1 检查 tailwind.config 中 `motion-reduce:` variant 可用性（BattlePage.vue 已使用 `motion-reduce:transition-none`）
  - [x] 7.2 GridCell.vue 中所有动效类（flash/pulse）添加 `motion-reduce:` 降级（JS层 prefers-reduced-motion 检测跳过动效）
  - [x] 7.3 NetworkOverlay.vue 的渐入渐出已有 `@media (prefers-reduced-motion: reduce)` 降级
  - [x] 7.4 确认所有 CSS transition/animation 均有 `motion-reduce:` 对应降级（GridCell transition-opacity, ControlBar transition-colors）

- [x] Task 8: 编写测试
  - [x] 8.1 GridCell.vue 测试：验证 role="button"、aria-label 正确且随值更新、Enter/Space 触发 +1、Shift+Enter 触发 -1、焦点环可见
  - [x] 8.2 useGridKeyboardNav.ts 测试：Arrow 键正确移动 focusRow/focusCol、边界不越界
  - [x] 8.3 DrugGrid.vue 测试：role="grid" 存在、列头 role="columnheader"
  - [x] 8.4 OperationLog aria-live 测试

## Dev Notes

### 前置依赖与已实现基础

本故事为**纯客户端改造**，无需修改服务端代码。

**已实现并可直接复用：**
- **Story 5.1**: BattlePage.vue 三段布局，已有 `motion-reduce:transition-none` 类
- **Story 5.2**: DrugGrid.vue、GridTargetRow.vue、GridCell.vue、GridHeader.vue 网格渲染框架
- **drugGridStore**: `gridData` Record 结构、`rowTotal`/`colTotal` computed
- **configStore**: `activeDrugColumns`（药品列配置）、`currentTemplate.targets`（目标名数组）
- **useConfirmDialog.ts**: 现有键盘事件处理模式（`e.key === 'Escape'`）— 可参考

**依赖但可能尚未实现的组件（5.3~5.7 为 ready-for-dev 或 backlog）：**
- **Story 5.3**: GridCell 的 +1/-1 点击交互函数（`handleIncrement`/`handleDecrement`）。若 5.3 已实现，键盘事件复用这些函数；若未实现，本故事自行添加 socket.emit 调用
- **Story 5.5**: NetworkOverlay.vue 断线遮罩。若已存在，添加 `role="alert"`；若不存在，仅在 StatusBar 中添加状态播报
- **Story 5.7**: OperationLog.vue 操作日志。若已存在，添加 `aria-live="polite"`；若不存在，跳过 AC4 相关 Task，留注释标记

**处理策略**：本故事的 Task 采用条件判断——先检查目标组件是否已存在及其当前状态，然后决定是"修改现有代码"还是"预留 ARIA 属性等待后续集成"。

### 关键架构决策

#### 1. GridCell ARIA 标签组装

GridCell 当前 props 只有 `targetIndex: number` 和 `drugKey: string`，不含可读名称。需要新增 props 或从 Store 内部解析：

**方案：新增 props（推荐）**
```typescript
// GridCell.vue 新增 props
const props = defineProps<{
  targetIndex: number
  drugKey: string
  targetName: string  // 新增：父组件传入可读目标名
  drugName: string    // 新增：父组件传入可读药品名
}>()

const ariaLabel = computed(() =>
  `目标${props.targetName} 药品${props.drugName} 当前值${value.value}。按 Enter 键加一，按 Shift 加 Enter 键减一。`
)
```

**GridTargetRow.vue 调用处修改：**
```vue
<GridCell
  v-for="drug in configStore.activeDrugColumns"
  :key="drug.key"
  :target-index="targetIndex"
  :drug-key="drug.key"
  :target-name="targetName"
  :drug-name="drug.name"
/>
```

**设计理由**：从父组件传 props 比 GridCell 内部重复引用 configStore 更清晰，避免每个格子独立查 Store。

#### 2. 键盘导航 composable 设计

```typescript
// packages/client/src/renderer/src/features/drug-grid/useGridKeyboardNav.ts
import { ref } from 'vue'

// 参数为 Getter 函数（响应式），防止药品列数动态变化时边界判断失效
export function useGridKeyboardNav(rowCount: () => number, colCount: () => number) {
  const focusRow = ref(0)
  const focusCol = ref(0)

  function handleKeydown(e: KeyboardEvent) {
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault()
        if (focusRow.value > 0) focusRow.value--
        break
      case 'ArrowDown':
        e.preventDefault()
        if (focusRow.value < rowCount() - 1) focusRow.value++
        break
      case 'ArrowLeft':
        e.preventDefault()
        if (focusCol.value > 0) focusCol.value--
        break
      case 'ArrowRight':
        e.preventDefault()
        if (focusCol.value < colCount() - 1) focusCol.value++
        break
    }
  }

  // 鼠标点击格子时同步内部焦点坐标，防止 Ghost Focus Desync
  function syncFocus(row: number, col: number) {
    focusRow.value = row
    focusCol.value = col
  }

  function isFocused(row: number, col: number): boolean {
    return focusRow.value === row && focusCol.value === col
  }

  return { focusRow, focusCol, handleKeydown, syncFocus, isFocused }
}
```

**DrugGrid 集成方式**：
- DrugGrid.vue 在外层容器绑定 `@keydown="gridNav.handleKeydown"`
- 通过 `provide('gridNav', gridNav)` 下发
- GridCell 通过 `inject('gridNav')` 获取，用 `isFocused(targetIndex, colIndex)` 判断是否获得焦点
- 当 `isFocused` 为 true 时，GridCell 自动 `ref.focus()`
- DrugGrid 初始化：`const gridNav = useGridKeyboardNav(() => configStore.currentTemplate.targets.length, () => configStore.activeDrugColumns.length)`（响应式 Getter）

**焦点触发方式（含 Roving Tabindex + 焦点同步）**：
```typescript
// GridCell.vue 内部
import { inject, watch, ref as templateRef } from 'vue'

const cellRef = templateRef<HTMLDivElement>()
const gridNav = inject<ReturnType<typeof useGridKeyboardNav>>('gridNav')

// GridCell 需要知道自己在网格中的列索引
const props = defineProps<{
  targetIndex: number
  drugKey: string
  targetName: string
  drugName: string
  colIndex: number  // 新增：列索引（父组件在 v-for 中传入 index）
}>()

// Roving Tabindex：仅当前焦点格子为 0，其余 -1
const tabindex = computed(() =>
  gridNav?.isFocused(props.targetIndex, props.colIndex) ? 0 : -1
)

// Arrow 键移动焦点时自动 focus DOM
watch(
  () => gridNav?.isFocused(props.targetIndex, props.colIndex),
  (focused) => {
    if (focused) cellRef.value?.focus()
  }
)

// aria-label 含操作指引
const ariaLabel = computed(() =>
  `目标${props.targetName} 药品${props.drugName} 当前值${value.value}。按 Enter 键加一，按 Shift 加 Enter 键减一。`
)
```

```vue
<!-- GridCell.vue template -->
<div
  ref="cellRef"
  role="button"
  :tabindex="tabindex"
  :aria-label="ariaLabel"
  @focus="gridNav?.syncFocus(targetIndex, colIndex)"
  @keydown.enter.prevent="handleIncrement"
  @keydown.space.prevent="handleIncrement"
  @keydown.shift.enter.prevent="handleDecrement"
  class="... focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-1 focus-visible:outline-none"
>
  {{ value }}
</div>
```

#### 3. 焦点环样式

使用 Tailwind `focus-visible` 确保只在键盘导航时显示焦点环（鼠标点击不显示）：

```
focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-1 focus-visible:ring-offset-tactical focus-visible:outline-none
```

`ring-offset-tactical` 使焦点环与暗色背景有清晰间距。若 Tailwind 配置中未定义 `ring-offset-tactical`，使用 `ring-offset-[#1a1a2e]`。

#### 4. prefers-reduced-motion 策略

BattlePage.vue 已使用 `motion-reduce:transition-none`，说明 Tailwind 的 `motion-reduce:` 变体已启用。

**全局降级方案：**
- GridCell 动效（5.3 的 flash/pulse）：添加 `motion-reduce:!duration-0 motion-reduce:!transition-none`
- NetworkOverlay 渐入渐出（5.5）：添加 `motion-reduce:transition-none`
- 所有 `transition-*` 和 `animate-*` 类旁添加 `motion-reduce:` 降级

**若动效通过 JS 控制**（如 5.3 的 `setTimeout` 方式），则需在 JS 中检测：
```typescript
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
// 如果为 true，跳过动效直接设置最终状态
```

#### 5. StatusBar 网络状态改造

当前 StatusBar.vue 仅有占位文字。改造后需展示实时网络状态：

```vue
<!-- StatusBar.vue 网络状态区域 -->
<span
  :role="isConnected ? 'status' : 'alert'"
  :aria-live="isConnected ? 'polite' : 'assertive'"
  class="flex items-center gap-1.5 text-[13px]"
>
  <span
    class="inline-block w-2 h-2 rounded-full"
    :class="isConnected ? 'bg-green-500' : 'bg-red-500'"
    aria-hidden="true"
  />
  <span>{{ isConnected ? '实时同步中' : '网络断开' }}</span>
</span>
```

**关键**：颜色指示灯使用 `aria-hidden="true"`（纯装饰），状态信息通过文字传达（色盲友好）。

### 现有代码与复用

| 组件/模块 | 当前状态 | 本故事操作 |
|-----------|---------|-----------|
| `GridCell.vue` | 纯展示 `<div>`，无交互 | **改造**：添加 role/tabindex/aria-label/键盘事件/焦点环 |
| `GridTargetRow.vue` | 行容器 `<div>` | **改造**：添加 role="row"，传递 targetName/drugName/colIndex 给 GridCell |
| `DrugGrid.vue` | 网格容器 `<div>` | **改造**：添加 role="grid"，集成键盘导航 composable，provide gridNav |
| `GridHeader.vue` | 列头 `<div>` | **改造**：添加 role="row"/role="columnheader" |
| `StatusBar.vue` | 仅占位文字 | **改造**：添加网络状态显示 + role="status"/role="alert" + 色盲友好文字 |
| `ControlBar.vue` | 仅占位文字（或 5.7 已改造） | **修改**：OperationLog 容器添加 aria-live |
| `BattlePage.vue` | 三段布局，已有 motion-reduce | **无需修改** |
| `useWebSocket.ts` | 暴露 isConnected/connectionStatus | 直接使用（StatusBar 读取状态） |

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **改造** | `packages/client/src/renderer/src/features/drug-grid/GridCell.vue` | ARIA + 键盘 + 焦点环 |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue` | role="row" + 传递 props |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` | role="grid" + 键盘导航 |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` | role="columnheader" |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/StatusBar.vue` | 网络状态 + ARIA + 色盲友好 |
| **改造** | `packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` | aria-live（若 5.7 已实现） |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/useGridKeyboardNav.ts` | 网格键盘导航 composable |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/useGridKeyboardNav.test.ts` | 键盘导航测试 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/GridCell.test.ts` | GridCell ARIA/键盘测试 |

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| GridCell 无 +1/-1 函数（5.3 未实现） | **必须** — 检查是否存在 handleIncrement/handleDecrement；若不存在，键盘事件直接 emit socket 事件（与 5.3 AC 对齐：`socket.emit('drug:increment', { roomId, targetIndex, drugKey, delta })`) |
| Arrow 键与浏览器默认滚动冲突 | **必须** — 在网格容器的 keydown handler 中 `e.preventDefault()` 阻止默认滚动 |
| 50+ 格子全部 tabindex="0" 造成"键盘陷阱" | **必须** — 使用 Roving Tabindex 模式：仅当前焦点格子 `tabindex="0"`，其余 `-1`。用户 Tab 一次进入、Tab 一次跳出，Arrow 键在内部漫游（W3C Grid 规范） |
| 鼠标点击格子后键盘方向键焦点瞬移回旧位置 | **必须** — GridCell `@focus` 事件调用 `gridNav.syncFocus(row, col)` 同步内部坐标。任何方式（鼠标/Tab/程序）使格子获焦时都更新 composable 状态 |
| composable 参数为静态值导致动态列数边界失效 | **必须** — `useGridKeyboardNav` 参数为 Getter 函数 `() => number`，内部调用 `colCount()` 获取实时值，药品列数变化后边界判断即时生效 |
| aria-label 缺少操作指引导致视障用户不知如何操作 | **必须** — aria-label 尾部追加："按 Enter 键加一，按 Shift 加 Enter 键减一。"
| aria-label 不随值更新 | **必须** — 使用 computed 动态生成 aria-label |
| 焦点环在鼠标点击时显示干扰体验 | **必须** — 使用 `focus-visible:` 而非 `focus:`，确保仅键盘触发时显示 |
| NetworkOverlay 或 OperationLog 不存在（5.5/5.7 未实现） | **必须** — 条件判断：文件存在才修改，不存在则跳过或在已存在组件上预留 |
| motion-reduce 降级遗漏某些动效 | **必须** — 全局搜索 `transition-`、`animate-`、`duration-` 类，确认都有 `motion-reduce:` 对应 |
| provide/inject 类型不匹配 | **必须** — 使用 InjectionKey 泛型确保类型安全 |
| 引入新依赖 | **禁止** — 使用 Vue 原生 + Tailwind 类名，不引入外部无障碍库 |
| 修改 drugGridStore 结构 | **禁止** — 只读取，不改变 Store 数据结构 |
| 修改 BattlePage.vue 布局 | **禁止** — 三段布局已完善，只改内部组件 |

### 测试策略

**Vitest（跟随项目现有测试框架）：**

**useGridKeyboardNav.test.ts 新建：**
1. ArrowDown 增加 focusRow，不超出 rowCount()-1
2. ArrowUp 减少 focusRow，不低于 0
3. ArrowRight 增加 focusCol，不超出 colCount()-1
4. ArrowLeft 减少 focusCol，不低于 0
5. isFocused 正确返回 true/false
6. syncFocus 正确更新 focusRow/focusCol（鼠标点击焦点同步验证）
7. rowCount/colCount 动态变化后边界判断使用最新值（响应式 Getter 验证）

**GridCell.test.ts 新建/扩展：**
1. 渲染包含 `role="button"` 属性
2. aria-label 正确拼接目标名、药品名、当前值 + 操作指引文字
3. 值变化后 aria-label 动态更新
4. Enter 键触发 +1 操作
5. Space 键触发 +1 操作
6. Shift+Enter 触发 -1 操作
7. 焦点环 class 在 focus-visible 时生效
8. Roving Tabindex：焦点格子 tabindex="0"，非焦点格子 tabindex="-1"
9. @focus 事件触发 syncFocus（模拟鼠标点击后 Arrow 键方向正确）

**测试文件位置：** 与源文件同目录（co-located）

**测试执行目录：** 从 `packages/client` 执行

**Mock 策略：**
```typescript
// Mock drugGridStore
vi.mock('@/stores/drugGrid', () => ({
  useDrugGridStore: () => ({
    gridData: { '0:jindan': 3 },
    rowTotal: () => computed(() => 3),
    colTotal: () => computed(() => 3),
  }),
}))

// Mock useWebSocket（StatusBar 网络状态）
vi.mock('@/shared/composables/useWebSocket', () => ({
  useWebSocket: () => ({
    isConnected: ref(true),
    connectionStatus: ref('connected'),
  }),
}))

// Mock socket.emit（键盘触发 +1/-1）
const mockEmit = vi.fn()
vi.mock('socket.io-client', () => ({
  io: () => ({ emit: mockEmit, on: vi.fn(), off: vi.fn() }),
}))
```

### 与相邻 Story 的边界

| Story | 关系 | 说明 |
|-------|------|------|
| **5.1** Tailwind 设计令牌 | **依赖** | motion-reduce: variant 已可用，设计令牌已就位 |
| **5.2** 网格渲染 | **依赖** | DrugGrid/GridTargetRow/GridCell 骨架已存在，本故事在其上添加 ARIA 和键盘 |
| **5.3** 网格交互动效 | **强关联** | 5.3 添加 +1/-1 点击交互；本故事为其添加键盘等效操作，并为所有动效添加 motion-reduce 降级 |
| **5.4** 实时同步引擎 | **无直接关系** | 纯服务端逻辑 |
| **5.5** 断线遮罩 | **集成点** | 若 NetworkOverlay 已存在，添加 role="alert"；StatusBar 网络状态独立实现 |
| **5.6** 房主修改称呼 | **依赖** | roomStore.targetNames 提供可读目标名用于 aria-label |
| **5.7** 操作日志 | **集成点** | 若 OperationLog 已存在，添加 aria-live="polite" |
| **6.1** 开启新局 | **无关** | 本故事不涉及 |

### 上一故事关键经验（来自 5.7 Dev Notes）

- 测试需从 `packages/client` 目录执行
- 使用 Vue 原生 + Tailwind 类名，禁止引入外部 UI 库
- 组件命名 PascalCase.vue，TS 文件 camelCase.ts
- co-located 测试文件（与源文件同目录）
- 单例 composable：模块顶层 ref 定义，所有调用共享数据
- useWebSocket 中使用 `SOCKET_EVENTS` 常量引用事件名
- configStore.activeDrugColumns 提供药品 key→name 映射
- roomStore.targetNames 提供目标可读名称

### Project Structure Notes

- 所有改造文件均在 `features/drug-grid/` 目录内
- useGridKeyboardNav.ts 新建在 `features/drug-grid/` 目录（专属于 drug-grid 模块）
- 测试文件 co-located 在同目录
- BattlePage.vue 不需要修改
- 服务端不需要任何修改

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Story 5.8: 无障碍与键盘操作支持 — 完整 AC 定义]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR20 无障碍实现 WCAG 2.1 AA]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR3 GridCell.vue 格子交互]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR5 前台意识确认感与动效降级]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR8 断线遮罩 NetworkOverlay]
- [Source: _bmad-output/planning-artifacts/epics.md # UX-DR22 OperationLog 操作日志]
- [Source: packages/client/src/renderer/src/features/drug-grid/GridCell.vue # 当前纯展示实现]
- [Source: packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue # 网格容器实现]
- [Source: packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue # 行组件实现]
- [Source: packages/client/src/renderer/src/features/drug-grid/GridHeader.vue # 列头实现]
- [Source: packages/client/src/renderer/src/features/drug-grid/StatusBar.vue # 状态栏占位实现]
- [Source: packages/client/src/renderer/src/features/drug-grid/BattlePage.vue # 三段布局 + motion-reduce]
- [Source: packages/client/src/renderer/src/shared/composables/useConfirmDialog.ts # 键盘事件处理模式]
- [Source: packages/client/src/renderer/src/shared/composables/useWebSocket.ts # isConnected/connectionStatus]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts # gridData Record 结构]
- [Source: packages/client/src/renderer/src/stores/config.ts # activeDrugColumns 药品字典]
- [Source: packages/client/src/renderer/src/stores/room.ts # targetNames 目标称呼]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无调试问题，所有 305 个测试一次性通过。

### Completion Notes List

- ✅ Task 1: GridCell.vue 完成 ARIA 改造 — role="button", 动态 aria-label（含操作指引）, roving tabindex, 键盘 Enter/Space +1, Shift+Enter -1, focus-visible 焦点环, @focus syncFocus 鼠标/键盘同步
- ✅ Task 2: DrugGrid.vue 添加 role="grid" + aria-label, 创建 useGridKeyboardNav composable（响应式 Getter 参数）, Arrow 键导航（边界停留不循环）, provide/inject 类型安全 InjectionKey
- ✅ Task 3: GridTargetRow.vue 添加 role="row" + role="rowheader", 向 GridCell 传递 targetName/drugName/colIndex props
- ✅ Task 4: GridHeader.vue 各药品列头添加 role="columnheader"
- ✅ Task 5: OperationLog.vue 添加 aria-live="polite" + aria-relevant="additions"
- ✅ Task 6: StatusBar.vue 从占位文字改造为完整网络状态显示 — 动态 role="status"↔"alert", aria-live="polite"↔"assertive", 色盲友好文字+颜色配合, 延迟显示; NetworkOverlay.vue 添加 role="alert" + aria-live="assertive"
- ✅ Task 7: prefers-reduced-motion 全局降级 — GridCell JS层检测跳过动效, CSS transition-opacity/transition-colors 添加 motion-reduce:transition-none, NetworkOverlay 和 global.css 已有降级确认无遗漏
- ✅ Task 8: 新建 useGridKeyboardNav.test.ts (13个测试), 重写 GridCell.test.ts (新增 ARIA/键盘/tabindex 测试), DrugGrid.test.ts 新增 3个 ARIA 测试, OperationLog.test.ts 新增 1个 aria-live 测试
- 全量回归：25 个测试文件 305 个测试全部通过，0 回归

### Change Log

- 2026-03-20: Story 5.8 全部实现完毕 — 无障碍 ARIA 属性、键盘导航、prefers-reduced-motion 降级、网络状态无障碍、操作日志 aria-live

### File List

| 操作 | 文件路径 |
|------|---------|
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridCell.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/StatusBar.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/ControlBar.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/OperationLog.vue` |
| 改造 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/NetworkOverlay.vue` |
| 新建 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/useGridKeyboardNav.ts` |
| 重写 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridCell.test.ts` |
| 新建 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/useGridKeyboardNav.test.ts` |
| 扩展 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts` |
| 扩展 | `drug-tracker/packages/client/src/renderer/src/features/drug-grid/OperationLog.test.ts` |