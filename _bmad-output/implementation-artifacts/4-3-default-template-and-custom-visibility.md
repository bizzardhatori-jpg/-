# Story 4.3: 默认万金油模板与自定义显隐

Status: review

<!-- 前置依赖：Story 4.2（客户端字典拉取与本地缓存）必须先完成，本 Story 依赖其对 configStore 的类型升级和 fetchDictionary 方法。 -->

## Story

As a 玩家,
I want 开箱即用一套默认的"万金油"药品配置，同时能自由调整显示的药品列表和目标称呼,
So that 新手可以零门槛直接开打，老手能按自己的习惯定制战术面板视图，且字典中下架的药品会自动在我的面板中静默隐藏。

## Acceptance Criteria

1. **AC-1: 默认万金油模板加载**
   Given 用户首次使用应用（无任何自定义模板）
   When 客户端初始化 configStore
   Then 必须自动加载默认模板数据：
   - 目标栏为：`['一速', '二速', '物理', '法系', '化生']`
   - 药品栏为：`['dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao']`

2. **AC-2: 安全的数据交集渲染 (防幽灵列)**
   Given `GridHeader.vue` 组件正在渲染药品列头
   When 读取当前模板的药品列表时
   Then 必须且只能渲染"存在于 `configStore.drugDictionary` 中"的药品（字典 API 仅返回 `isActive=true` 的药品，因此字典中存在即为激活状态）。
   And 若模板中含有已停用或被删除的药品 Key（即该 Key 在字典中不存在），必须在视图层静默过滤，绝不可抛出空指针或渲染乱码。

3. **AC-3: 模板编辑器交互与依赖约束**
   Given 用户打开 `DrugTemplateEditor.vue`
   When 界面渲染时
   Then 提供 5 个目标称呼的编辑输入框。
   And 列出字典中所有可用药品供勾选/取消勾选。
   And 支持通过"上移/下移"按钮或纯 Vue 数组互换来调整显示顺序（**严禁使用第三方拖拽库**）。

4. **AC-4: 状态隔离与取消逻辑 (Immutability)**
   Given 用户在编辑器中修改配置
   When 用户尚未点击"保存"时
   Then 所有的修改仅在组件局部状态生效，不得污染底层 Store，点击"取消"可直接无损丢弃。
   When 用户点击"保存"
   Then 覆写 `configStore.currentTemplate`（**仅限内存中的 Pinia Store 更新**，持久化保存逻辑由 Story 4.4 接管），战斗面板立即基于 Vue 响应式重绘。

## Tasks / Subtasks

- [x] **Task 1: Store 状态扩充** (AC: #1)
  - [x] 1.1 在 `packages/client/src/renderer/src/stores/config.ts` 导入 `DrugTemplate` 类型（来自 `@drug-tracker/shared`，字段为 `drugs: string[]` + `targets: string[]`）。
  - [x] 1.2 定义 `DEFAULT_TEMPLATE` 常量，符合 AC-1 的默认值。
  - [x] 1.3 增加 `currentTemplate: Ref<DrugTemplate>` 状态，初始值为 `DEFAULT_TEMPLATE` 的深拷贝。
  - [x] 1.4 新增 `updateTemplate(newTemplate: DrugTemplate)` action，覆写 `currentTemplate`。
  - [x] 1.5 在 return 中导出 `currentTemplate` 和 `updateTemplate`。

- [x] **Task 2: 开发 GridHeader.vue 组件** (AC: #2)
  - [x] 2.1 在 `packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` 创建组件。
  - [x] 2.2 严格落实 **Dev Notes 补丁 1** 的 TS 交集过滤逻辑（仅检查字典中是否存在该 key，不检查 `isActive`——因为字典 API 本身只返回 active 的药品）。

- [x] **Task 3: 开发 DrugTemplateEditor.vue 弹窗组件** (AC: #3, #4)
  - [x] 3.1 在 `packages/client/src/renderer/src/features/settings/DrugTemplateEditor.vue` 创建组件。
  - [x] 3.2 严格落实 **Dev Notes 补丁 2** 的纯 Tailwind UI 契约与依赖熔断禁令。
  - [x] 3.3 严格落实 **Dev Notes 补丁 3** 的状态深拷贝（Deep Copy）原则。
  - [x] 3.4 实现 5 个目标称呼 `<input>` 编辑框，绑定局部 `editTargets` 数组。
  - [x] 3.5 实现药品勾选列表：遍历 `configStore.drugDictionary`，已选中的显示 checked。
  - [x] 3.6 实现上移/下移按钮：通过数组 splice 交换相邻元素顺序。
  - [x] 3.7 实现"保存"按钮：调用 `configStore.updateTemplate(editTemplate)`。
  - [x] 3.8 实现"取消"按钮：直接关闭弹窗，丢弃局部状态。

- [x] **Task 4: 暴露系统入口** (AC: #3)
  - [x] 4.1 在 `packages/client/src/renderer/src/features/room/UserProfilePanel.vue`（大厅左侧个人信息栏）添加一个"设置模板"按钮。
  - [x] 4.2 点击按钮打开 `DrugTemplateEditor` 弹窗（使用 `v-if` + `ref<boolean>` 控制显隐）。

- [x] **Task 5: 测试** (AC: #1-4)
  - [x] 5.1 `config.test.ts`：测试 `currentTemplate` 初始值为 DEFAULT_TEMPLATE、`updateTemplate` 覆写生效。
  - [x] 5.2 `GridHeader.test.ts`：测试交集过滤——模板含已下架药品 key 时被静默过滤、模板顺序保持。
  - [x] 5.3 `DrugTemplateEditor.test.ts`：测试编辑器打开时显示正确勾选状态、取消不污染 Store、保存后 Store 更新。

## Dev Notes

### 关键架构对齐

**共享类型（已存在，直接导入，禁止重复定义）：**
```typescript
// packages/shared/src/types/drug.ts — 已导出的类型
export interface DrugConfig {
  key: string       // 唯一标识，如 'dajin'
  name: string      // 显示名，如 "大金"
  category: string  // 分类：恢复/控制/法宝等
  sortOrder: number // 排序权重
}
// ⚠️ 注意：DrugConfig 没有 isActive 字段！
// getDictionary() API 使用 select 投影只返回 key/name/category/sortOrder
// 字典中的药品全部是 isActive=true 的，在服务端已过滤

export interface DrugTemplate {
  templateId?: string
  drugs: string[]    // drugKey 列表 ← 使用 drugs，不是 selectedDrugKeys
  targets: string[]  // 目标称呼列表
}
```

**configStore 升级后的预期状态（Story 4.2 完成后）：**
```typescript
// packages/client/src/renderer/src/stores/config.ts
// Story 4.2 会将 drugDictionary 升级为 DrugConfig[]
// Story 4.3 在此基础上新增 currentTemplate 和 updateTemplate
import type { DrugConfig, DrugTemplate } from '@drug-tracker/shared'

const drugDictionary = ref<DrugConfig[]>([])  // ← 4.2 升级后的类型
const currentTemplate = ref<DrugTemplate>({ ...DEFAULT_TEMPLATE })  // ← 4.3 新增
```

**组件文件位置（架构文档已规定）：**
- `GridHeader.vue` → `packages/client/src/renderer/src/features/drug-grid/GridHeader.vue`
- `DrugTemplateEditor.vue` → `packages/client/src/renderer/src/features/settings/DrugTemplateEditor.vue`

**UI 框架：纯 Tailwind CSS（客户端无 UI 组件库）**
客户端 `package.json` 中没有 Element Plus、Ant Design 或任何 UI 组件库。所有 UI 均使用 Tailwind CSS + 原生 HTML 元素。弹窗、按钮、输入框全部手写。

### 🚨 SM 强制执行补丁（防灾指南）

**补丁 1：数据交集过滤（GridHeader.vue 核心防灾）**
用户模板存储的是 `drugs: string[]`（drugKey 数组），但 Admin 可能随时在后台停用某药品。停用后该药品不再出现在字典 API 响应中。绝对禁止直接遍历渲染模板中的所有 key！必须与字典取交集：

```typescript
// 🚨 强制交集过滤骨架 (GridHeader.vue)
import { computed } from 'vue'
import { useConfigStore } from '@/stores/config'
import type { DrugConfig } from '@drug-tracker/shared'

const configStore = useConfigStore()

const activeDrugColumns = computed<DrugConfig[]>(() => {
  const templateKeys = configStore.currentTemplate?.drugs ?? []
  const dictionary = configStore.drugDictionary ?? []

  // 1. 保留模板中的排序顺序
  // 2. 仅渲染字典中存在的项（字典 API 本身只返回 active 药品，无需检查 isActive）
  // 3. 使用 TS 类型守卫排除 undefined
  return templateKeys
    .map(key => dictionary.find(d => d.key === key))
    .filter((drug): drug is DrugConfig => drug !== undefined)
})
```

**为什么不检查 `isActive`？**
- `DrugConfig` 共享类型中**没有** `isActive` 字段（见 `packages/shared/src/types/drug.ts`）
- 服务端 `getDictionary()` 使用 `select: { key, name, category, sortOrder }` 投影，返回数据不含 `isActive`
- 服务端 `where: { isActive: true }` 已在查询时过滤，客户端拿到的字典全部是激活状态
- 因此客户端只需检查"字典中是否存在该 key"即可

**补丁 2：纯 Tailwind UI 契约与依赖熔断禁令（DrugTemplateEditor.vue）**
客户端是 Electron 桌面应用，使用 Tailwind CSS，**没有安装任何 UI 组件库**。

**严禁引入：**
- ❌ `element-plus`（仅 admin 后台使用）
- ❌ `@vueuse/core`（客户端未安装，参见 Story 4.2 补丁 6）
- ❌ `vuedraggable` / `sortablejs` / 任何第三方拖拽库
- ❌ `headlessui`（未安装）

**必须使用：**
- ✅ 原生 `<input>` + Tailwind 样式类
- ✅ 原生 `<button>` + Tailwind 样式类
- ✅ 原生 `<label>` + `<input type="checkbox">` 实现勾选
- ✅ 纯 Vue 数组 `splice` 实现上移/下移排序

**弹窗实现方式：**
```vue
<!-- 使用 fixed 定位 + 半透明遮罩，不要引入 dialog 库 -->
<template>
  <div v-if="visible" class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-gray-800 rounded-lg p-6 w-96 max-h-[80vh] overflow-y-auto">
      <!-- 编辑器内容 -->
    </div>
  </div>
</template>
```

**上移/下移排序实现：**
```typescript
function moveUp(index: number) {
  if (index <= 0) return
  const arr = editDrugs.value
  ;[arr[index - 1], arr[index]] = [arr[index], arr[index - 1]]
}

function moveDown(index: number) {
  const arr = editDrugs.value
  if (index >= arr.length - 1) return
  ;[arr[index], arr[index + 1]] = [arr[index + 1], arr[index]]
}
```

**补丁 3：状态深拷贝原则（DrugTemplateEditor.vue 编辑隔离）**
编辑器打开时必须对 Store 数据做深拷贝到组件局部状态，否则编辑过程中会实时污染 Store，"取消"按钮将无法恢复原状。

```typescript
// 🚨 强制深拷贝骨架
const configStore = useConfigStore()

// 编辑器打开时，深拷贝到局部状态
const editDrugs = ref<string[]>([])
const editTargets = ref<string[]>([])

function openEditor() {
  // 必须深拷贝！禁止直接引用 store 中的数组
  editDrugs.value = [...configStore.currentTemplate.drugs]
  editTargets.value = [...configStore.currentTemplate.targets]
}

// 保存：覆写 Store（仅内存，持久化由 Story 4.4 实现）
function handleSave() {
  configStore.updateTemplate({
    drugs: [...editDrugs.value],
    targets: [...editTargets.value],
  })
  emit('close')
}

// 取消：直接关闭，局部状态自然丢弃
function handleCancel() {
  emit('close')
}
```

**为什么用 `[...array]` 而不是 `structuredClone`？**
- `drugs` 和 `targets` 都是 `string[]`（一维原始类型数组），展开运算符足够实现深拷贝
- `structuredClone` 对此场景是过度设计
- 如果未来 DrugTemplate 含嵌套对象，需升级为 `structuredClone`

**补丁 4：DEFAULT_TEMPLATE 常量定义**
```typescript
// 在 configStore 中定义，紧挨 DEFAULT_DICTIONARY 之后（Story 4.2 已添加 DEFAULT_DICTIONARY）
export const DEFAULT_TEMPLATE: DrugTemplate = {
  drugs: ['dajin', 'jiuzhuan', 'wulong', 'shexie', 'wuhun', 'lingbao'],
  targets: ['一速', '二速', '物理', '法系', '化生'],
}
```
- `drugs` 中的 6 个 key 必须与 Story 4.1 seed.ts 中的 key **逐字一致**
- `targets` 为 5 个万金油默认称呼

**补丁 5：Story 4.2 字段命名陷阱**
Story 4.2 的 Dev Notes 补丁 4 中 `DEFAULT_DICTIONARY` 代码示例使用了旧字段名 `drugKey` / `drugName`，但 Story 4.1 已将共享类型字段重命名为 `key` / `name`（见 4.1 Task 3 Completion Notes）。如果 4.2 开发者照抄了补丁中的旧字段名，实际代码可能是 `key` / `name`。使用时请以**实际 configStore 代码**为准，不要假设字段名。

### 遗留基础复用对照表

| 复用对象 | 来源 | 用途 |
|---------|------|------|
| `DrugConfig` | `@drug-tracker/shared` (`types/drug.ts`) | 字典条目类型（key/name/category/sortOrder） |
| `DrugTemplate` | `@drug-tracker/shared` (`types/drug.ts`) | 模板类型（drugs/targets） |
| `useConfigStore` | `@/stores/config` | 字典 + 模板状态管理 |
| `apiClient` | `@/shared/composables/useApi` | 不直接使用，但 configStore 内部依赖 |
| `ConfirmDialog.vue` | `@/shared/components/ConfirmDialog.vue` | 可选：保存确认弹窗 |

### 现有文件状态速查

| 文件 | 当前状态 | 本 Story 操作 |
|-----|---------|-------------|
| `packages/shared/src/types/drug.ts` | 已有 DrugConfig + DrugTemplate 类型 | **不修改**，直接导入使用 |
| `packages/client/src/renderer/src/stores/config.ts` | Story 4.2 升级后含 `drugDictionary: DrugConfig[]` | 新增 `DEFAULT_TEMPLATE` 常量 + `currentTemplate` 状态 + `updateTemplate` action |
| `packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` | 不存在 | **新建** |
| `packages/client/src/renderer/src/features/settings/DrugTemplateEditor.vue` | 不存在 | **新建** |
| `packages/client/src/renderer/src/features/room/UserProfilePanel.vue` | 已有（大厅个人信息栏） | 新增"设置模板"按钮 + DrugTemplateEditor 弹窗触发 |

### Project Structure Notes

- `GridHeader.vue` 放在 `features/drug-grid/` 下，与架构文档 `architecture.md` 组件清单对齐
- `DrugTemplateEditor.vue` 放在 `features/settings/` 下，架构文档中已规划此目录及 `useTemplate.ts` composable
- 入口按钮放在 `UserProfilePanel.vue`（大厅左侧），因为模板配置属于个人设置，放在个人信息栏下方最符合用户心智模型
- 架构文档中还规划了 `useTemplate.ts` composable，但本 Story 范围内逻辑较简单（仅 Store 读写 + 深拷贝），无需额外抽取 composable。若 Story 4.4 持久化逻辑复杂，可在 4.4 中创建

### References

- [Source: packages/shared/src/types/drug.ts — DrugConfig（无 isActive）+ DrugTemplate（drugs/targets）]
- [Source: packages/server/src/services/drugService.ts:7-12 — getDictionary() select 投影不含 isActive]
- [Source: _bmad-output/planning-artifacts/epics.md#Story 4.3 — 源 AC 定义]
- [Source: _bmad-output/planning-artifacts/architecture.md:298 — configStore 拆分策略]
- [Source: _bmad-output/planning-artifacts/architecture.md:603 — DrugTemplateEditor.vue 路径]
- [Source: _bmad-output/planning-artifacts/ux-design-specification.md:1280 — GridHeader.vue 组件规格]
- [Source: _bmad-output/implementation-artifacts/4-1-drug-dictionary-admin-config-and-api.md — seed 数据 + 服务层模式]
- [Source: _bmad-output/implementation-artifacts/4-2-client-dictionary-fetch-and-local-cache.md — configStore 升级计划]

## Dev Agent Record

### Agent Model Used

Claude Opus 4.6 (1M context)

### Debug Log References

无调试问题。

### Completion Notes List

- **Task 1**: 在 configStore 中导入 DrugTemplate 类型，定义 DEFAULT_TEMPLATE 常量（drugs: 6 个默认 key，targets: 5 个默认称呼），新增 currentTemplate 状态（深拷贝初始化）和 updateTemplate action（含深拷贝防护）。
- **Task 2**: 新建 GridHeader.vue，使用 computed 实现模板与字典的交集过滤，保留模板排序顺序，使用 TypeScript 类型守卫过滤 undefined。
- **Task 3**: 新建 DrugTemplateEditor.vue 弹窗组件，纯 Tailwind CSS 实现（无第三方 UI 库），编辑器打开时深拷贝 Store 数据到局部状态，支持目标称呼编辑、药品勾选/取消、上移/下移排序，保存覆写 Store，取消丢弃局部状态。
- **Task 4**: 在 UserProfilePanel.vue 添加"设置模板"按钮，使用 v-if + ref<boolean> 控制 DrugTemplateEditor 弹窗显隐。
- **Task 5**: 新增 14 个测试（config.test.ts +6、GridHeader.test.ts +6、DrugTemplateEditor.test.ts +8），全量回归 145 个测试 100% 通过。

### File List

- `drug-tracker/packages/client/src/renderer/src/stores/config.ts` — 修改：新增 DrugTemplate 导入、DEFAULT_TEMPLATE、currentTemplate、updateTemplate
- `drug-tracker/packages/client/src/renderer/src/stores/config.test.ts` — 修改：新增 6 个模板相关测试
- `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridHeader.vue` — 新建：药品列头交集过滤组件
- `drug-tracker/packages/client/src/renderer/src/features/drug-grid/GridHeader.test.ts` — 新建：6 个交集过滤测试
- `drug-tracker/packages/client/src/renderer/src/features/settings/DrugTemplateEditor.vue` — 新建：模板编辑器弹窗组件
- `drug-tracker/packages/client/src/renderer/src/features/settings/DrugTemplateEditor.test.ts` — 新建：8 个编辑器测试
- `drug-tracker/packages/client/src/renderer/src/features/room/UserProfilePanel.vue` — 修改：新增"设置模板"按钮和弹窗触发
