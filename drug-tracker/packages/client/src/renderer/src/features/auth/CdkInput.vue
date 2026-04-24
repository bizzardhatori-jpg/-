<script setup lang="ts">
import { ref } from 'vue'
import { useAuthStore } from '@/stores/auth'
import { useToast } from '@/shared/composables/useToast'

const authStore = useAuthStore()
const toast = useToast()

const cdkCode = ref('')
const error = ref('')
const submitting = ref(false)

function validate(): boolean {
  if (!cdkCode.value.trim()) {
    error.value = '请输入卡密'
    return false
  }
  error.value = ''
  return true
}

async function handleSubmit() {
  if (!validate() || submitting.value) return

  submitting.value = true
  error.value = ''
  try {
    // 数据清洗：去空格 + 大写（玩家从微信/QQ 复制常带空格或小写）
    const sanitizedCode = cdkCode.value.trim().toUpperCase()
    await authStore.activateCdk(sanitizedCode)
    toast.success('VIP 激活成功')
    cdkCode.value = ''
  } catch (err: unknown) {
    // 响应拦截器已将 API message 提取到 error.message
    const msg = (err as Error).message || '激活失败'
    toast.error(msg)
    error.value = msg
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <form @submit.prevent="handleSubmit" class="flex flex-col gap-2">
    <label class="text-[13px] text-[#b0b8c4]">卡密激活</label>
    <input
      v-model="cdkCode"
      type="text"
      placeholder="请输入卡密"
      autocomplete="off"
      class="h-[36px] px-3 rounded-[6px] bg-[#0d1117] text-[#e0e0e0] text-sm border outline-none transition-colors w-full"
      :class="error ? 'border-[#f44336]' : 'border-[#30363d] focus:border-[#58a6ff]'"
    />
    <button
      type="submit"
      :disabled="submitting"
      class="h-[36px] w-full rounded-[6px] bg-[#238636] hover:bg-[#2ea043] text-white text-sm font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center"
    >
      <template v-if="submitting">
        <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
      </template>
      <template v-else>激活</template>
    </button>
    <p v-if="error" class="text-[12px] text-[#f44336]">{{ error }}</p>
  </form>
</template>
