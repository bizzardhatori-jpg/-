<script setup lang="ts">
import { computed, ref, watch, onBeforeUnmount, inject } from 'vue'
import { useDrugGridStore } from '@/stores/drugGrid'
import { useConfigStore } from '@/stores/config'
import { useRoomStore } from '@/stores/room'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import { GRID_NAV_KEY, type GridKeyboardNav } from './useGridKeyboardNav'

const props = defineProps<{
  targetIndex: number
  drugKey: string
  targetName: string
  drugName: string
  colIndex: number
  disabled?: boolean
}>()

const store = useDrugGridStore()
const configStore = useConfigStore()
const roomStore = useRoomStore()
const { socket, connectionStatus, isConnected } = useWebSocket()

const gridNav = inject<GridKeyboardNav | undefined>(GRID_NAV_KEY, undefined)
const cellRef = ref<HTMLDivElement>()

// Story 5-5: 断线或同步中时自动 disabled
// 使用 socket 实际状态兜底（connectionStatus ref 可能因重连未及时更新）
const isDisabled = computed(() =>
  props.disabled || !(isConnected.value || socket.value?.connected) || store.isSyncing
)

// 组件内创建专属 computed — 生命周期与组件绑定，销毁时自动 GC
// 组件内创建专属 computed — 生命周期与组件绑定，销毁时自动 GC
const value = computed(() => store.gridData[`${props.targetIndex}:${props.drugKey}`] ?? 0)

// Roving Tabindex：仅当前焦点格子为 0，其余 -1
const tabindex = computed(() =>
  gridNav?.isFocused(props.targetIndex, props.colIndex) ? 0 : -1
)

// 动态 aria-label（含操作指引）
const ariaLabel = computed(() =>
  `目标${props.targetName} 药品${props.drugName} 当前值${value.value}。按 Enter 键加一，按 Shift 加 Enter 键减一。`
)

// 阈值变色：基于 value / drugMaxQuantity 百分比
const thresholdClass = computed(() => {
  if (value.value === 0) return 'text-data'
  const max = configStore.getDrugMaxQuantity(props.drugKey)
  const pct = (value.value / max) * 100
  if (pct >= 80) return 'text-danger'
  if (pct >= 50) return 'text-warn'
  return 'text-data'
})

// 动效状态管理（含狂点防御 + prefers-reduced-motion 降级）
const animState = computed(() => store.cellAnimations[`${props.targetIndex}:${props.drugKey}`])
const animClass = ref('')
let animTimer: number | null = null
const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

watch(animState, (state) => {
  if (!state) return

  // 狂点防御：清除上一个未完成的清理定时器，重新计时
  if (animTimer !== null) window.clearTimeout(animTimer)

  // prefers-reduced-motion：跳过动效，直接清除
  if (prefersReducedMotion) {
    animClass.value = ''
    store.clearAnimation(props.targetIndex, props.drugKey)
    return
  }

  animClass.value = state.type === 'self-flash' ? 'animate-self-flash' : 'animate-sync-pulse'
  const duration = state.type === 'self-flash' ? 150 : 250

  animTimer = window.setTimeout(() => {
    animClass.value = ''
    store.clearAnimation(props.targetIndex, props.drugKey)
    animTimer = null
  }, duration)
}, { deep: true })

// Arrow 键移动焦点时自动 focus DOM
watch(
  () => gridNav?.isFocused(props.targetIndex, props.colIndex),
  (focused) => {
    if (focused) cellRef.value?.focus()
  }
)

// 组件销毁时清理定时器
onBeforeUnmount(() => {
  if (animTimer !== null) window.clearTimeout(animTimer)
})

// 左键 +1 / Shift+左键 -1
function handleClick(event: MouseEvent) {
  if (isDisabled.value) return
  const delta = event.shiftKey ? -1 : 1
  // 1. 立即播放动效
  store.triggerSelfFlash(props.targetIndex, props.drugKey)
  // 2. 发送给服务端
  socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    drugKey: props.drugKey,
    delta,
  })
}

// 减号热区触发 -1
function handleDecrement() {
  if (isDisabled.value) return
  store.triggerSelfFlash(props.targetIndex, props.drugKey)
  socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    drugKey: props.drugKey,
    delta: -1,
  })
}

// 键盘 +1（Enter / Space）
function handleKeyIncrement() {
  if (isDisabled.value) return
  store.triggerSelfFlash(props.targetIndex, props.drugKey)
  socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    drugKey: props.drugKey,
    delta: 1,
  })
}

// 键盘 -1（Shift+Enter）
function handleKeyDecrement() {
  if (isDisabled.value) return
  store.triggerSelfFlash(props.targetIndex, props.drugKey)
  socket.value?.emit(SOCKET_EVENTS.DRUG_INCREMENT, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    drugKey: props.drugKey,
    delta: -1,
  })
}
</script>

<template>
  <div
    ref="cellRef"
    data-testid="grid-cell"
    role="button"
    :tabindex="tabindex"
    :aria-label="ariaLabel"
    class="relative group select-none flex items-center justify-center bg-cell
           text-base md:text-xl font-semibold tabular-nums border border-grid cursor-pointer
           min-h-[36px] md:min-h-[48px]
           focus-visible:ring-2 focus-visible:ring-blue-400 focus-visible:ring-offset-1 focus-visible:ring-offset-tactical focus-visible:outline-none"
    :class="[
      thresholdClass,
      animClass,
      isDisabled ? 'pointer-events-none opacity-50' : 'hover:bg-cell-hover',
    ]"
    @click="handleClick"
    @focus="gridNav?.syncFocus(props.targetIndex, props.colIndex)"
    @keydown.enter.prevent="handleKeyIncrement"
    @keydown.space.prevent="handleKeyIncrement"
    @keydown.shift.enter.prevent="handleKeyDecrement"
  >
    {{ value }}
    <!-- 隐藏减号热区 -->
    <div
      v-if="!isDisabled"
      data-testid="minus-hotzone"
      class="absolute bottom-0 right-0 flex items-center justify-center
             opacity-0 group-hover:opacity-100 transition-opacity motion-reduce:transition-none
             bg-gray-500/50 rounded-tl text-xs cursor-pointer"
      :style="{ width: 'var(--undo-hotzone)', height: 'var(--undo-hotzone)' }"
      @click.stop="handleDecrement"
    >
      −
    </div>
  </div>
</template>
