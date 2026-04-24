<script setup lang="ts">
import { ref } from 'vue'
import { useConfigStore } from '@/stores/config'

const emit = defineEmits<{ close: [] }>()

const configStore = useConfigStore()

// 深拷贝到局部状态，隔离编辑
const editDrugs = ref<string[]>([...configStore.currentTemplate.drugs])
const editTargets = ref<string[]>([...configStore.currentTemplate.targets])

// 药品勾选状态：基于字典列表判断是否被选中
function isDrugSelected(key: string): boolean {
  return editDrugs.value.includes(key)
}

function toggleDrug(key: string): void {
  const idx = editDrugs.value.indexOf(key)
  if (idx >= 0) {
    editDrugs.value.splice(idx, 1)
  } else {
    editDrugs.value.push(key)
  }
}

// 上移/下移排序
function moveUp(index: number): void {
  if (index <= 0) return
  const arr = editDrugs.value
  ;[arr[index - 1], arr[index]] = [arr[index], arr[index - 1]]
}

function moveDown(index: number): void {
  const arr = editDrugs.value
  if (index >= arr.length - 1) return
  ;[arr[index], arr[index + 1]] = [arr[index + 1], arr[index]]
}

function handleSave(): void {
  configStore.updateTemplate({
    drugs: [...editDrugs.value],
    targets: [...editTargets.value],
  })
  emit('close')
}

function handleCancel(): void {
  emit('close')
}
</script>

<template>
  <div class="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
    <div class="bg-gray-800 rounded-lg p-6 w-96 max-h-[80vh] overflow-y-auto">
      <h2 class="text-lg font-bold text-white mb-4">编辑模板</h2>

      <!-- 目标称呼编辑 -->
      <div class="mb-4">
        <h3 class="text-sm font-medium text-gray-300 mb-2">目标称呼</h3>
        <div class="space-y-2">
          <input
            v-for="(_, idx) in editTargets"
            :key="idx"
            v-model="editTargets[idx]"
            type="text"
            class="w-full px-3 py-1.5 text-sm rounded bg-gray-700 text-white border border-gray-600 focus:border-blue-500 focus:outline-none"
            :placeholder="`目标 ${idx + 1}`"
          />
        </div>
      </div>

      <!-- 药品勾选列表 -->
      <div class="mb-4">
        <h3 class="text-sm font-medium text-gray-300 mb-2">可用药品</h3>
        <div class="space-y-1">
          <label
            v-for="drug in configStore.drugDictionary"
            :key="drug.key"
            class="flex items-center gap-2 px-2 py-1 rounded hover:bg-gray-700 cursor-pointer"
          >
            <input
              type="checkbox"
              :checked="isDrugSelected(drug.key)"
              class="rounded"
              @change="toggleDrug(drug.key)"
            />
            <span class="text-sm text-gray-200">{{ drug.name }}</span>
          </label>
        </div>
      </div>

      <!-- 已选药品排序 -->
      <div v-if="editDrugs.length > 0" class="mb-4">
        <h3 class="text-sm font-medium text-gray-300 mb-2">药品顺序</h3>
        <div class="space-y-1">
          <div
            v-for="(drugKey, idx) in editDrugs"
            :key="drugKey"
            class="flex items-center justify-between px-2 py-1 rounded bg-gray-700"
          >
            <span class="text-sm text-gray-200">
              {{ configStore.drugDictionary.find(d => d.key === drugKey)?.name ?? drugKey }}
            </span>
            <div class="flex gap-1">
              <button
                :disabled="idx === 0"
                class="px-1.5 py-0.5 text-xs rounded bg-gray-600 text-gray-300 hover:bg-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
                @click="moveUp(idx)"
              >
                ↑
              </button>
              <button
                :disabled="idx === editDrugs.length - 1"
                class="px-1.5 py-0.5 text-xs rounded bg-gray-600 text-gray-300 hover:bg-gray-500 disabled:opacity-30 disabled:cursor-not-allowed"
                @click="moveDown(idx)"
              >
                ↓
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="flex justify-end gap-2 pt-2 border-t border-gray-700">
        <button
          class="px-4 py-1.5 text-sm rounded bg-gray-600 text-gray-300 hover:bg-gray-500"
          @click="handleCancel"
        >
          取消
        </button>
        <button
          class="px-4 py-1.5 text-sm rounded bg-blue-600 text-white hover:bg-blue-500"
          @click="handleSave"
        >
          保存
        </button>
      </div>
    </div>
  </div>
</template>
