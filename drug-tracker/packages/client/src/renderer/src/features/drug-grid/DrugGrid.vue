<script setup lang="ts">
import { computed, provide, ref, onMounted, onUnmounted } from 'vue'
import { useConfigStore } from '@/stores/config'
import { useDrugGridStore } from '@/stores/drugGrid'
import { useRoomStore } from '@/stores/room'
import GridTargetRow from './GridTargetRow.vue'
import { useGridKeyboardNav, GRID_NAV_KEY } from './useGridKeyboardNav'

const configStore = useConfigStore()
const drugGridStore = useDrugGridStore()
const roomStore = useRoomStore()

const displayTargetNames = computed(() => {
  if (roomStore.targetNames.length > 0) return roomStore.targetNames
  return configStore.currentTemplate.targets
})

const gridNav = useGridKeyboardNav(
  () => displayTargetNames.value.length,
  () => configStore.activeDrugColumns.length
)
provide(GRID_NAV_KEY, gridNav)

// 响应式断点检测（800px = md）
const isCompact = ref(false)
let mql: MediaQueryList | null = null
function updateCompact(e: MediaQueryListEvent | MediaQueryList) {
  isCompact.value = !e.matches
}
onMounted(() => {
  mql = window.matchMedia('(min-width: 800px)')
  isCompact.value = !mql.matches
  mql.addEventListener('change', updateCompact)
})
onUnmounted(() => {
  mql?.removeEventListener('change', updateCompact)
})

const drugCount = computed(() => configStore.activeDrugColumns.length)

// 标准模式：目标列80px + 药品列均分 + 合计列
// 紧凑模式：目标列60px + 药品列均分（无合计列）
const activeGridCols = computed(() =>
  isCompact.value
    ? `60px repeat(${drugCount.value}, 1fr)`
    : `80px repeat(${drugCount.value}, 1fr) 1fr`
)

// 纵向统计
const colTotals = new Map<string, ReturnType<typeof drugGridStore.colTotal>>()
function getColTotal(drugKey: string) {
  if (!colTotals.has(drugKey)) {
    colTotals.set(drugKey, drugGridStore.colTotal(drugKey))
  }
  return colTotals.get(drugKey)!
}

const grandTotalValue = computed(() => {
  let sum = 0
  for (const val of Object.values(drugGridStore.gridData)) {
    sum += val
  }
  return sum
})

// === 需求2：药品列头下拉替换 ===
const openDrugDropdown = ref<string | null>(null) // 当前打开的药品列 key

function toggleDrugDropdown(drugKey: string) {
  openDrugDropdown.value = openDrugDropdown.value === drugKey ? null : drugKey
}

// 可选药品列表：字典中排除当前模板已选的其他列（允许选自身以关闭）
function availableDrugsFor(currentKey: string) {
  const selectedKeys = new Set(configStore.currentTemplate.drugs)
  selectedKeys.delete(currentKey)
  return configStore.drugDictionary.filter(d => !selectedKeys.has(d.key))
}

function replaceDrug(colIndex: number, newKey: string) {
  const drugs = [...configStore.currentTemplate.drugs]
  drugs[colIndex] = newKey
  configStore.updateTemplate({
    ...configStore.currentTemplate,
    drugs,
  })
  openDrugDropdown.value = null
}

function closeDrugDropdown() {
  openDrugDropdown.value = null
}
</script>

<template>
  <div
    data-testid="drug-grid"
    role="grid"
    aria-label="药品消耗记录网格"
    class="w-full h-full overflow-auto bg-tactical"
    @keydown="gridNav.handleKeydown"
  >
    <div
      class="grid min-w-full"
      :style="{ gridTemplateColumns: activeGridCols }"
    >
      <!-- === 顶部表头行 === -->
      <!-- 左上角 -->
      <div
        role="columnheader"
        class="sticky top-0 left-0 z-30 flex items-center justify-center bg-header text-secondary
               text-[11px] md:text-[13px] font-medium border border-grid
               min-h-[36px] md:min-h-[48px]"
      />

      <!-- 药品列头（可点击下拉替换） -->
      <div
        v-for="(drug, colIdx) in configStore.activeDrugColumns"
        :key="drug.key"
        role="columnheader"
        class="sticky top-0 relative flex items-center justify-center bg-header text-secondary
               text-[11px] md:text-[13px] font-medium border border-grid cursor-pointer
               hover:bg-cell-hover hover:text-data transition-colors
               min-h-[36px] md:min-h-[48px]"
        :class="openDrugDropdown === drug.key ? 'z-50' : 'z-20'"
        @click="toggleDrugDropdown(drug.key)"
      >
        {{ drug.name }}
        <span class="ml-0.5 text-[9px] opacity-50">&#9662;</span>

        <!-- 下拉菜单 -->
        <div
          v-if="openDrugDropdown === drug.key"
          class="absolute top-full left-0 mt-0.5 w-28 max-h-48 overflow-y-auto
                 bg-gray-800 border border-gray-600 rounded shadow-lg z-50"
          @click.stop
        >
          <div
            v-for="option in availableDrugsFor(drug.key)"
            :key="option.key"
            class="px-2 py-1.5 text-xs cursor-pointer hover:bg-cell-hover transition-colors"
            :class="option.key === drug.key ? 'text-primary font-bold' : 'text-data'"
            @click="replaceDrug(colIdx, option.key)"
          >
            {{ option.name }}
          </div>
        </div>
      </div>

      <!-- 点击外部关闭下拉 -->
      <Teleport to="body">
        <div
          v-if="openDrugDropdown"
          class="fixed inset-0 z-40"
          @click="closeDrugDropdown"
        />
      </Teleport>

      <!-- 合计列头（标准模式） -->
      <div
        role="columnheader"
        class="sticky top-0 z-20 items-center justify-center bg-header text-secondary text-xs font-bold border border-grid hidden md:flex"
        style="min-height: 48px;"
      >
        合计
      </div>

      <!-- === 数据行 === -->
      <GridTargetRow
        v-for="(target, index) in displayTargetNames"
        :key="index"
        :target-index="index"
        :target-name="target"
        :is-host="roomStore.isCurrentUserHost"
        :drug-count="drugCount"
      />

      <!-- === 底部统计行（标准模式） === -->
      <!-- 左侧 "全局" -->
      <div
        class="sticky left-0 z-10 items-center justify-center bg-header text-secondary text-xs font-bold border border-grid hidden md:flex"
        style="min-height: 48px;"
      >
        全局
      </div>

      <!-- 每药品纵向总消耗 -->
      <div
        v-for="drug in configStore.activeDrugColumns"
        :key="'total-' + drug.key"
        data-testid="col-total"
        class="items-center justify-center bg-header text-data text-sm font-bold border border-grid hidden md:flex"
        style="min-height: 48px;"
      >
        {{ getColTotal(drug.key).value }}
      </div>

      <!-- 全局总和 -->
      <div
        data-testid="grand-total"
        class="items-center justify-center bg-header font-bold border border-grid hidden md:flex"
        style="min-height: 48px; color: #ffc107; font-size: 16px;"
      >
        {{ grandTotalValue }}
      </div>
    </div>
  </div>
</template>
