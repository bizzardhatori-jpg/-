<script setup lang="ts">
import { ref, nextTick } from 'vue'
import { useConfigStore, TARGET_PRESETS } from '@/stores/config'
import { useDrugGridStore } from '@/stores/drugGrid'
import { useRoomStore } from '@/stores/room'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { SOCKET_EVENTS } from '@drug-tracker/shared'
import GridCell from './GridCell.vue'

const props = defineProps<{
  targetIndex: number
  targetName: string
  isHost: boolean
  drugCount: number
}>()

const configStore = useConfigStore()
const drugGridStore = useDrugGridStore()
const roomStore = useRoomStore()
const { socket } = useWebSocket()

const rowTotalValue = drugGridStore.rowTotal(props.targetIndex)

// 下拉面板状态
const isDropdownOpen = ref(false)
const isCustomInput = ref(false)
const customValue = ref('')
const customInput = ref<HTMLInputElement | null>(null)

function toggleDropdown() {
  if (!props.isHost) return
  if (isDropdownOpen.value) {
    closeDropdown()
  } else {
    isDropdownOpen.value = true
    isCustomInput.value = false
    customValue.value = ''
  }
}

function closeDropdown() {
  isDropdownOpen.value = false
  isCustomInput.value = false
}

function selectPreset(name: string) {
  if (name === props.targetName) {
    closeDropdown()
    return
  }
  emitTargetUpdate(name)
  closeDropdown()
}

function showCustomInput() {
  isCustomInput.value = true
  customValue.value = props.targetName
  nextTick(() => {
    customInput.value?.focus()
    customInput.value?.select()
  })
}

function confirmCustom() {
  const trimmed = customValue.value.trim()
  if (trimmed && trimmed !== props.targetName) {
    emitTargetUpdate(trimmed)
  }
  closeDropdown()
}

function emitTargetUpdate(newName: string) {
  if (!socket.value?.connected || !roomStore.roomId) return
  socket.value.emit(SOCKET_EVENTS.TARGET_UPDATE, {
    roomId: roomStore.roomId,
    targetIndex: props.targetIndex,
    newName,
  })
}
</script>

<template>
  <!-- 使用 display:contents 让子元素直接参与父 grid 布局 -->

  <!-- 左侧目标名称 -->
  <div
    role="rowheader"
    class="sticky left-0 flex items-center justify-center bg-header text-data
           text-[11px] md:text-[13px] font-medium border border-grid relative
           min-h-[36px] md:min-h-[48px]"
    :class="[
      isDropdownOpen ? 'z-50' : 'z-10',
      { 'cursor-pointer hover:text-primary': isHost }
    ]"
    data-testid="target-name"
    @click="toggleDropdown"
  >
    <span>{{ targetName }}</span>
    <span v-if="isHost" class="ml-0.5 text-[9px] opacity-50">&#9662;</span>

    <!-- 分组下拉面板 -->
    <Teleport to="body">
      <div
        v-if="isDropdownOpen"
        class="fixed inset-0 z-40"
        @click="closeDropdown"
      />
    </Teleport>
    <div
      v-if="isDropdownOpen"
      class="absolute left-0 top-full mt-0.5 w-36 max-h-64 overflow-y-auto
             bg-gray-800 border border-gray-600 rounded shadow-lg z-50"
      style="scrollbar-width: thin;"
      @click.stop
      @keydown.escape="closeDropdown"
    >
      <!-- 预设分组 -->
      <template v-for="group in TARGET_PRESETS" :key="group.group">
        <div class="px-2 pt-1.5 pb-0.5 text-[10px] text-gray-500 font-medium select-none">
          {{ group.group }}
        </div>
        <div
          v-for="option in group.options"
          :key="option"
          class="px-3 py-1 text-xs cursor-pointer hover:bg-cell-hover transition-colors"
          :class="option === targetName ? 'text-primary font-bold' : 'text-data'"
          @click="selectPreset(option)"
        >
          {{ option }}
        </div>
      </template>

      <!-- 分隔线 + 自定义输入 -->
      <div class="border-t border-gray-600 mt-1 pt-1 px-2 pb-2">
        <div v-if="!isCustomInput"
          data-testid="custom-input-trigger"
          class="px-1 py-1 text-[10px] text-gray-400 cursor-pointer hover:text-data transition-colors text-center"
          @click="showCustomInput"
        >
          自定义输入...
        </div>
        <div v-else class="flex gap-1">
          <input
            ref="customInput"
            v-model="customValue"
            data-testid="custom-name-input"
            class="flex-1 px-1.5 py-1 text-xs bg-gray-700 text-data border border-gray-600 rounded
                   focus:border-focus focus:outline-none"
            maxlength="20"
            placeholder="输入称呼"
            @keyup.enter="confirmCustom"
            @keyup.escape="closeDropdown"
          />
          <button
            class="px-2 py-1 text-[10px] rounded bg-primary text-white hover:bg-primary-hover"
            @click="confirmCustom"
          >
            确定
          </button>
        </div>
      </div>
    </div>
  </div>

  <!-- 药品格子 -->
  <GridCell
    v-for="(drug, colIdx) in configStore.activeDrugColumns"
    :key="drug.key"
    :target-index="targetIndex"
    :drug-key="drug.key"
    :target-name="targetName"
    :drug-name="drug.name"
    :col-index="colIdx"
  />

  <!-- 横向合计（标准模式） -->
  <div
    data-testid="row-total"
    class="items-center justify-center bg-header text-data text-sm font-bold border border-grid hidden md:flex
           min-h-[48px]"
  >
    {{ rowTotalValue }}
  </div>
</template>
