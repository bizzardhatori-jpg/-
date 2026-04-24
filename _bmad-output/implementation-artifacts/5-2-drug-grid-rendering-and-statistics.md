# Story 5.2: 记药网格渲染与横纵统计

Status: review

<!-- Note: Validation is optional. Run validate-create-story for quality check before dev-story. -->

## Story

As a 房间内的玩家,
I want 看到清晰的 5×N 记药网格和实时消耗统计,
So that 我可以一目了然地掌握敌方所有目标的药品消耗情况。

## Acceptance Criteria (AC)

### AC1: 网格渲染 — 5 目标 × N 药品响应式网格
```
Given 用户进入房间且 drugGrid Store 已从服务端快照初始化（首次进入时 grid 为空，所有值为 0）
When DrugGrid.vue 渲染（UX-DR4）
Then 呈现 5 目标 × N 药品的响应式自适应网格
And 左侧固定目标列（80px 宽）显示敌方称呼（默认：一速/二速/物理/法系/化生）
And 上方固定药品列头（GridHeader.vue，UX-DR26）显示药品名称（来自用户模板与字典交集）
And 中部数据区在药品列过多时支持横向滚动，目标行过多时支持纵向滚动
And 固定列和固定列头在滚动时保持锚定不动
```

### AC2: 目标行渲染
```
Given GridTargetRow.vue 渲染目标行（UX-DR23）
When 每行数据展示
Then 左侧显示目标称呼，右侧依次渲染该目标每种药品的计数格子
```

### AC3: drugGrid Store 数据结构
```
Given drugGrid Pinia Store 数据结构
When Store 初始化
Then 以 { [targetIndex:drugKey]: number } 扁平结构存储网格数据
And 通过 computed 精准订阅单格数据，实现局部渲染（避免整网格重绘）
```

### AC4: 横纵统计
```
Given 横纵统计数据展示（FR-307，UX-DR25）
When 网格数据变化
Then 每行最右侧实时显示该目标的总消耗（横向统计）
And 面板最底部实时显示每种药品的全局总消耗（纵向统计）
And 标准模式完整显示统计，紧凑模式隐藏统计区域
```

## Tasks / Subtasks

- [x] Task 0: 将 activeDrugColumns 逻辑收口至 config Store (AC: #1)
  - [x] 0.1 在 `stores/config.ts` 中新增 `activeDrugColumns` computed getter（模板×字典交集过滤）
  - [x] 0.2 重构 `GridHeader.vue`：删除组件内部的 `activeDrugColumns` computed，改为读取 `configStore.activeDrugColumns`
  - [x] 0.3 确保 GridHeader.test.ts 通过（mock configStore.activeDrugColumns）
- [x] Task 1: 扩展 drugGrid Pinia Store (AC: #3)
  - [x] 1.1 定义网格数据键格式约定 `${targetIndex}:${drugKey}`
  - [x] 1.2 添加 `rowTotal(targetIndex)` 横向统计 computed（store 内只做统计，不做单格订阅）
  - [x] 1.3 添加 `colTotal(drugKey)` 纵向统计 computed
  - [x] 1.4 添加 `initGrid()` 空网格初始化方法
- [x] Task 2: 创建 GridCell.vue 单元格组件 (AC: #1, #2)
  - [x] 2.1 接收 targetIndex + drugKey props
  - [x] 2.2 组件内部创建专属 `computed(() => store.gridData[key] ?? 0)` 实现单格精准订阅
  - [x] 2.3 渲染数字，使用 tabular-nums + text-data 样式
  - [x] 2.4 预留 bg-cell 背景、hover 样式供后续故事使用
- [x] Task 3: 创建 GridTargetRow.vue 目标行组件 (AC: #2, #4)
  - [x] 3.1 左侧 sticky 目标称呼列（80px，bg-header）
  - [x] 3.2 中部依次渲染 GridCell.vue（每种药品一格），药品列表从 `configStore.activeDrugColumns` 获取
  - [x] 3.3 最右侧显示横向统计（该目标总消耗）
- [x] Task 4: 重构 DrugGrid.vue 主网格容器 (AC: #1, #4)
  - [x] 4.1 实现滚动容器：overflow-x-auto + overflow-y-auto
  - [x] 4.2 顶部 sticky 行：空白角标(80px) + GridHeader 药品列头 + "合计"标签。GridHeader 本身是纯 flex 药品列容器（无左侧占位），角标与数据区目标列自然对齐
  - [x] 4.3 中部：每个目标渲染一个 GridTargetRow
  - [x] 4.4 底部统计行：左侧 "合计" 标签 + 每列纵向总消耗
  - [x] 4.5 标准模式显示统计区域，紧凑模式隐藏（`hidden md:flex`）
- [x] Task 5: 编写测试 (AC: #1-#4)
  - [x] 5.1 drugGrid store 测试：rowTotal / colTotal 逻辑正确性
  - [x] 5.2 DrugGrid.vue 渲染测试：验证 5 行 × N 列网格结构
  - [x] 5.3 GridTargetRow.vue 测试：验证目标称呼 + 格子 + 行统计渲染

## Dev Notes

### 前置依赖：Story 5.1 必须先完成

本故事假定 Story 5.1 已实现：
- Tailwind 设计令牌已在 `global.css` 中配置（bg-tactical, bg-cell, bg-header, text-data, text-secondary, border-grid 等）
- BattlePage.vue 已重写为三段布局（StatusBar / DrugGrid / ControlBar）
- 800px 断点已覆盖 Tailwind 默认 md（`--breakpoint-md: 800px`）
- 间距令牌可用：`--cell-size: 64px`, `--cell-size-compact: 48px`, `--target-col-width: 80px`

### 关键架构决策

#### 1. 网格数据键格式

drugGrid Store 使用扁平 `Record<string, number>` 存储，键格式为 `${targetIndex}:${drugKey}`：

```typescript
// 示例数据：
{
  "0:dajin": 3,    // 一速 消耗了 3 瓶大金
  "0:jiuzhuan": 1, // 一速 消耗了 1 瓶九转
  "2:shexie": 5,   // 物理 消耗了 5 瓶蛇蝎
}
```

**与服务端事件对齐**：`DrugIncrementPayload` 已定义 `{ targetIndex: number, drugKey: string, delta: 1 | -1 }`，客户端收到 `drug:updated` 后用 `${targetIndex}:${drugKey}` 组合键写入 store。

#### 2. 单格精准订阅（避免整网格重绘）

**Store 不暴露 cellValue 方法！** 由每个 `GridCell.vue` 组件在自身 `<script setup>` 内创建专属 computed：

```typescript
// GridCell.vue 内部（正确做法）
const store = useDrugGridStore()
const value = computed(() => store.gridData[`${props.targetIndex}:${props.drugKey}`] ?? 0)
```

Vue 响应式系统保证：只有该格对应的 `gridData[key]` 值变化时，才触发该格重渲染。

**禁止在 Store 中写返回 computed 的工厂函数**（如 `function cellValue(...) { return computed(...) }`）。
原因：若在 `v-for` 模板中调用 `store.cellValue(i, key)`，Vue 每次渲染都会创建全新 Computed 对象且无法被 GC 回收，导致内存泄漏和性能雪崩。将 computed 创建放在组件 setup 中，生命周期与组件绑定，组件销毁时自动清理。

#### 3. 横纵统计 computed

```typescript
// 横向统计：某目标所有药品消耗总和
function rowTotal(targetIndex: number): ComputedRef<number> {
  return computed(() => {
    let sum = 0
    for (const [key, val] of Object.entries(gridData.value)) {
      if (key.startsWith(`${targetIndex}:`)) sum += val
    }
    return sum
  })
}

// 纵向统计：某药品所有目标消耗总和
function colTotal(drugKey: string): ComputedRef<number> {
  return computed(() => {
    let sum = 0
    for (const [key, val] of Object.entries(gridData.value)) {
      if (key.endsWith(`:${drugKey}`)) sum += val
    }
    return sum
  })
}
```

#### 4. CSS Sticky 双向固定方案

网格需要同时固定左侧目标列和顶部药品列头：

```
┌─────────┬──────────────────────────┬──────┐
│ (角标)   │  大金  九转  五龙 ...    │ 合计  │  ← sticky top: 0
├─────────┼──────────────────────────┼──────┤
│ 一速     │   3    1    0  ...      │  4   │
│ 二速     │   0    2    1  ...      │  3   │  ← 中部滚动区
│ 物理     │   5    0    0  ...      │  5   │
│ 法系     │   1    1    3  ...      │  5   │
│ 化生     │   0    0    2  ...      │  2   │
├─────────┼──────────────────────────┼──────┤
│ 合计     │   9    4    6  ...      │  19  │  ← 底部统计行
└─────────┴──────────────────────────┴──────┘
     ↑ sticky left: 0
```

**实现方式**：使用 CSS Grid 或 Table + `position: sticky`

```css
/* 目标列固定 */
.target-cell {
  position: sticky;
  left: 0;
  z-index: 10;
  width: var(--target-col-width); /* 80px */
  background: var(--color-header, #12122a);
}

/* 列头固定 */
.header-row {
  position: sticky;
  top: 0;
  z-index: 20;
  background: var(--color-header, #12122a);
}

/* 左上角标（双向 sticky） */
.corner-cell {
  position: sticky;
  left: 0;
  top: 0;
  z-index: 30;
  background: var(--color-header, #12122a);
}
```

**z-index 层级**：角标(30) > 列头行(20) > 目标列(10) > 数据格(auto)

### 现有代码与复用

| 组件/模块 | 状态 | 说明 |
|-----------|------|------|
| `GridHeader.vue` | **已存在，需微调** | 已实现交集过滤但逻辑需迁移至 configStore getter，组件改为读取 `configStore.activeDrugColumns` |
| `BattlePage.vue` | Story 5.1 重写后已是三段布局 | DrugGrid 作为中部 flex-1 嵌入 |
| `drugGrid.ts` Store | 已存在，仅有 `gridData` ref | 本故事扩展 rowTotal/colTotal（不加 cellValue 方法） |
| `config.ts` Store | 已存在，需扩展 | 新增 `activeDrugColumns` getter（模板×字典交集），统一供 GridHeader/DrugGrid/GridTargetRow 使用 |
| `useWebSocket.ts` | 已存在 | 已监听 ROOM_DISSOLVED/MEMBER_KICKED 清空 gridData |
| `DrugConfig` 类型 | `@drug-tracker/shared` | `{ key, name, category, sortOrder }` |
| `DrugTemplate` 类型 | `@drug-tracker/shared` | `{ drugs: string[], targets: string[] }` |
| `SOCKET_EVENTS` | `@drug-tracker/shared` | `DRUG_UPDATED`, `DRUG_CLEARED` 等已定义 |

### 目标列表来源

目标称呼从 `useConfigStore().currentTemplate.targets` 获取：

```typescript
// 默认值（config.ts）
export const DEFAULT_TEMPLATE: DrugTemplate = {
  drugs: ['dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'],
  targets: ['一速', '二速', '物理', '法系', '化生'],  // 5 个目标
}
```

目标列固定为 5 个（targetIndex 0-4），名称可通过 Story 5.6 房主编辑修改。

### 药品列来源 — 强制逻辑收口

**绝对禁止**在 `DrugGrid.vue`、`GridHeader.vue`、`GridTargetRow.vue` 中各自编写交集过滤代码！

必须在 `stores/config.ts` 中新增唯一的 `activeDrugColumns` getter，所有组件统一调用：

```typescript
// stores/config.ts 新增
const activeDrugColumns = computed<DrugConfig[]>(() => {
  const templateKeys = currentTemplate.value?.drugs ?? []
  const dict = drugDictionary.value ?? []
  return templateKeys
    .map(key => dict.find(d => d.key === key))
    .filter((drug): drug is DrugConfig => drug !== undefined)
})

return { /* ...existing */ activeDrugColumns }
```

然后重构 `GridHeader.vue`，删除组件内重复的 `activeDrugColumns` computed，改为：

```vue
<!-- GridHeader.vue 重构后 -->
<script setup lang="ts">
import { useConfigStore } from '@/stores/config'
const configStore = useConfigStore()
</script>

<template>
  <div class="flex items-center gap-1">
    <div v-for="drug in configStore.activeDrugColumns" :key="drug.key" ...>
      {{ drug.name }}
    </div>
  </div>
</template>
```

**原因**：若列头和数据区各自维护一份过滤逻辑，后续迭代（如新增"隐藏零消耗药品"功能）极大概率只改一处，导致列头与数据列数不一致的毁灭性错位 Bug。

### 文件变更清单

| 操作 | 文件路径 | 说明 |
|------|---------|------|
| **修改** | `packages/client/src/renderer/src/stores/config.ts` | 新增 `activeDrugColumns` computed getter |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` | 删除内部 activeDrugColumns computed，改用 configStore.activeDrugColumns |
| **修改** | `packages/client/src/renderer/src/stores/drugGrid.ts` | 扩展 rowTotal / colTotal / initGrid（不加 cellValue） |
| **修改** | `packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` | 从 5.1 占位升级为完整网格（sticky 滚动 + 统计） |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue` | 目标行组件 |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/GridCell.vue` | 单元格组件（只读显示，交互在 5.3） |
| **新建** | `packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts` | 网格渲染测试 |
| **新建** | `packages/client/src/renderer/src/stores/drugGrid.test.ts` | Store 逻辑测试 |

### 组件架构

```
DrugGrid.vue (overflow-x-auto, overflow-y-auto 滚动容器)
├── [header-row] (sticky top:0)
│   ├── [corner-cell] (sticky left:0 + top:0, z-30, 空白或"目标"标签)
│   ├── GridHeader.vue (药品列头，已存在)
│   └── [row-total-header] ("合计" 标签, hidden md:block)
├── GridTargetRow.vue × 5 (每目标一行)
│   ├── [target-cell] (sticky left:0, 目标称呼, 80px)
│   ├── GridCell.vue × N (每药品一格)
│   └── [row-total-cell] (横向统计, hidden md:block)
└── [stats-row] (底部纵向统计, hidden md:flex)
    ├── [stats-label] (sticky left:0, "合计")
    ├── [col-total] × N (每药品全局总消耗)
    └── [grand-total] (全局总和)
```

### 响应式策略

- **标准模式 (≥800px)**：完整显示网格 + 横向统计 + 纵向统计
- **紧凑模式 (<800px)**：网格正常显示，横向统计列和底部纵向统计行隐藏
- 使用 Tailwind `hidden md:flex` / `hidden md:block` 控制统计区域可见性
- GridCell 在标准模式使用 `--cell-size: 64px`，紧凑模式使用 `--cell-size-compact: 48px`

### 滚动容器注意事项

- DrugGrid.vue 已在 BattlePage 中作为 `flex-1 overflow-hidden` 子元素
- DrugGrid 内部才是实际滚动容器（`overflow-x-auto overflow-y-auto`）
- 确保 sticky 元素的父容器是滚动容器本身，否则 sticky 不生效
- 不需要 JavaScript 滚动逻辑，纯 CSS sticky 即可

### GridCell.vue 设计要点

本故事只做**只读数字显示**，交互（+1/-1、闪烁动效、阈值变色）在 Story 5.3 实现。

```vue
<!-- GridCell.vue 概念结构 -->
<script setup lang="ts">
import { computed } from 'vue'
import { useDrugGridStore } from '@/stores/drugGrid'

const props = defineProps<{
  targetIndex: number
  drugKey: string
}>()

const store = useDrugGridStore()

// 组件内创建专属 computed — 生命周期与组件绑定，销毁时自动 GC
// Vue 响应式精准追踪：只有该 key 的值变化时，此格才重绘
const value = computed(() => store.gridData[`${props.targetIndex}:${props.drugKey}`] ?? 0)
</script>

<template>
  <div
    class="flex items-center justify-center bg-cell text-data font-semibold tabular-nums border border-grid"
    :style="{ width: 'var(--cell-size)', height: 'var(--cell-size)' }"
  >
    {{ value }}
  </div>
</template>
```

**紧凑模式**：使用 `md:w-[var(--cell-size)] w-[var(--cell-size-compact)]` 或直接用 CSS 自定义属性 + 媒体查询。

**反模式警告**：绝对不要在 Store 中写 `function cellValue(...) { return computed(...) }` 然后在模板 v-for 中调用。每次渲染都会创建新 Computed 对象导致内存泄漏。

### 防灾清单

| 潜在灾难 | 预防措施 |
|----------|---------|
| 在模板 v-for 中直接调用返回 computed 的 store 工厂函数 | **禁止** — 每次渲染创建新 Computed 对象。工厂函数（cellValue/rowTotal/colTotal）只能在 `<script setup>` 中调用，赋值给 const 持有 |
| 在 GridHeader/DrugGrid/GridTargetRow 中各自写交集过滤逻辑 | **禁止** — 必须统一使用 `configStore.activeDrugColumns` getter，逻辑只存一份 |
| 在 GridCell 中实现点击事件 | **禁止** — +1/-1 交互在 Story 5.3 |
| 在 GridCell 中实现阈值变色 | **禁止** — 变色逻辑在 Story 5.3 |
| 在 GridCell 中实现动效 | **禁止** — 闪烁动效在 Story 5.3 |
| 引入 UI 库 | **禁止** — 纯 Tailwind 实现 |
| 引入 @vueuse/core | **禁止** — 不依赖此库 |
| 创建 tailwind.config.js | **禁止** — Tailwind 4 零配置，用 @theme CSS |
| 修改路由 | **禁止** — 已就绪 |
| 硬编码目标名称 | **禁止** — 从 configStore.currentTemplate.targets 读取 |
| 硬编码药品列表 | **禁止** — 从 configStore.activeDrugColumns 获取 |
| gridData 键用下划线分隔 | **禁止** — 必须用冒号 `${targetIndex}:${drugKey}` |
| 整网格 v-for 直接读 gridData | **禁止** — 必须在 GridCell 组件内 computed 精准订阅单格 |
| 修改 drugGrid store 的 gridData 类型 | **禁止** — 保持 `Record<string, number>`，其他故事依赖此类型 |
| 使用 JavaScript 实现滚动同步 | **不推荐** — 优先使用 CSS sticky |
| 忘记 z-index 层级 | 角标(30) > 列头(20) > 目标列(10) |

### 测试策略

**Vitest + @vue/test-utils：**

1. **drugGrid.test.ts**（Store 逻辑测试）：
   - `rowTotal` 正确求和某目标所有药品
   - `colTotal` 正确求和某药品所有目标
   - gridData 变化时 computed 自动更新
   - 空 gridData 时统计返回 0

2. **DrugGrid.test.ts**（组件渲染测试）：
   - 验证 5 个 GridTargetRow 渲染
   - 验证 GridHeader 存在
   - 验证底部统计行渲染（需 mock configStore.activeDrugColumns）
   - 验证 GridCell 内部 computed 订阅正确（数字显示与 gridData 值一致）

3. **GridTargetRow.test.ts**（可选）：
   - 验证目标名称显示
   - 验证 N 个 GridCell 渲染
   - 验证行统计数值

**测试文件位置**：
- Store 测试：`packages/client/src/renderer/src/stores/drugGrid.test.ts`
- 组件测试：`packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts`

**Mock 策略**：
- Mock `useConfigStore` 返回固定的 drugDictionary 和 currentTemplate
- Mock `useDrugGridStore` 注入测试数据到 gridData
- 不测试 CSS 渲染效果（JSDOM 无 CSS 引擎）

### Project Structure Notes

- 所有新组件放在 `packages/client/src/renderer/src/features/drug-grid/` 目录
- 遵循 PascalCase.vue 命名
- Store 扩展在原有 `stores/drugGrid.ts` 中进行
- 测试文件同目录并排或 stores 目录下

### References

- [Source: _bmad-output/planning-artifacts/epics.md # Epic 5 Story 5.2]
- [Source: _bmad-output/implementation-artifacts/5-1-tailwind-design-tokens-and-battle-panel-layout.md]
- [Source: packages/client/src/renderer/src/stores/drugGrid.ts — 现有 gridData ref]
- [Source: packages/client/src/renderer/src/stores/config.ts — DEFAULT_TEMPLATE.targets / drugDictionary]
- [Source: packages/client/src/renderer/src/features/drug-grid/GridHeader.vue — 药品列头交集过滤]
- [Source: packages/shared/src/types/drug.ts — DrugConfig / DrugIncrementPayload / DrugTemplate]
- [Source: packages/shared/src/constants/socketEvents.ts — DRUG_UPDATED / DRUG_CLEARED]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

- GridHeader.test.ts 初次运行需从 packages/client 目录执行（vitest.config.ts 路径）
- Mock 需返回真正的 Vue `computed()` 而非 `{ get value() }` 普通对象，否则模板 ref 自动解包失败
- BattlePage.test.ts 需增加 configStore/drugGridStore mock（DrugGrid 升级后依赖这两个 store）

### Completion Notes List

- ✅ Task 0: activeDrugColumns 逻辑从 GridHeader.vue 迁移至 configStore，所有组件统一使用 configStore.activeDrugColumns
- ✅ Task 1: drugGrid Store 扩展 rowTotal/colTotal/initGrid，键格式 `${targetIndex}:${drugKey}`
- ✅ Task 2: GridCell.vue 创建，组件内 computed 精准订阅单格，tabular-nums 样式，响应式尺寸
- ✅ Task 3: GridTargetRow.vue 创建，sticky 目标列 + GridCell 渲染 + 横向统计
- ✅ Task 4: DrugGrid.vue 从占位升级为完整网格（sticky 列头/角标、GridTargetRow×5、底部纵向统计、全局总和、hidden md:flex 响应式）
- ✅ Task 5: 测试覆盖 drugGrid.test.ts (10 cases) + DrugGrid.test.ts (6 cases) + GridTargetRow.test.ts (4 cases) + GridHeader.test.ts 更新 (4 cases)
- ✅ BattlePage.test.ts 适配更新（增加 store mock）
- 全部 188 测试通过，0 回归

### File List

- `packages/client/src/renderer/src/stores/config.ts` — 新增 `activeDrugColumns` computed getter
- `packages/client/src/renderer/src/stores/drugGrid.ts` — 扩展 rowTotal / colTotal / initGrid
- `packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` — 重构：删除内部过滤逻辑，改用 configStore.activeDrugColumns
- `packages/client/src/renderer/src/features/drug-grid/DrugGrid.vue` — 从占位升级为完整网格容器
- `packages/client/src/renderer/src/features/drug-grid/GridCell.vue` — **新建** 单元格组件
- `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.vue` — **新建** 目标行组件
- `packages/client/src/renderer/src/stores/drugGrid.test.ts` — **新建** Store 逻辑测试
- `packages/client/src/renderer/src/features/drug-grid/DrugGrid.test.ts` — **新建** 网格渲染测试
- `packages/client/src/renderer/src/features/drug-grid/GridTargetRow.test.ts` — **新建** 目标行测试
- `packages/client/src/renderer/src/features/drug-grid/GridHeader.test.ts` — 更新 mock 适配
- `packages/client/src/renderer/src/features/drug-grid/BattlePage.test.ts` — 更新 mock 适配
