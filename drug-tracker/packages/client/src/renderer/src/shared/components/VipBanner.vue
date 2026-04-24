<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

defineEmits<{
  'activate-click': []
}>()

const authStore = useAuthStore()
</script>

<template>
  <div
    v-if="authStore.isVipExpired"
    class="w-full px-4 py-3 flex items-center justify-between rounded"
    style="background: #FFF2F0; border: 1px solid #FFCCC7;"
  >
    <span style="color: #F5222D; font-weight: 600; font-size: 13px;">VIP 已过期，请续费以继续创建房间</span>
    <button
      class="px-3 py-1 rounded text-sm font-medium"
      style="background: #F5222D; color: #fff;"
      @click="$emit('activate-click')"
    >
      立即激活
    </button>
  </div>
</template>
