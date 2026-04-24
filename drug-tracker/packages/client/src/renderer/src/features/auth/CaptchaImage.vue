<script setup lang="ts">
import { ref, onMounted } from 'vue'
import { apiClient } from '@/shared/composables/useApi'
import type { ApiResponse } from '@drug-tracker/shared'

const emit = defineEmits<{
  'update:captchaId': [id: string]
}>()

const svgData = ref('')
const loading = ref(false)

async function refresh() {
  loading.value = true
  try {
    const res = await apiClient.get<ApiResponse<{ captchaId: string; svg: string }>>('/api/auth/captcha')
    svgData.value = res.data.data.svg
    emit('update:captchaId', res.data.data.captchaId)
  } catch {
    svgData.value = ''
  } finally {
    loading.value = false
  }
}

onMounted(refresh)

defineExpose({ refresh })
</script>

<template>
  <div class="flex items-center gap-2">
    <div
      v-if="!loading && svgData"
      v-html="svgData"
      class="w-[120px] h-[40px] rounded-md overflow-hidden cursor-pointer bg-[#0d1117] [&>svg]:w-full [&>svg]:h-full"
      @click="refresh"
    />
    <div
      v-else
      class="w-[120px] h-[40px] rounded-md bg-[#0d1117] flex items-center justify-center cursor-pointer"
      @click="refresh"
    >
      <div class="w-6 h-6 border-2 border-[#58a6ff] border-t-transparent rounded-full animate-spin" />
    </div>
    <button
      type="button"
      class="text-[#8892a0] hover:text-[#58a6ff] transition-colors"
      title="刷新验证码"
      @click="refresh"
    >
      <svg xmlns="http://www.w3.org/2000/svg" class="w-5 h-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M21.5 2v6h-6M2.5 22v-6h6M2 11.5a10 10 0 0 1 18.8-4.3M22 12.5a10 10 0 0 1-18.8 4.2" />
      </svg>
    </button>
  </div>
</template>
