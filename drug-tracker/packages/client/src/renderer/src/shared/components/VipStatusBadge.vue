<script setup lang="ts">
import { useAuthStore } from '@/stores/auth'

const authStore = useAuthStore()
</script>

<template>
  <span
    v-if="authStore.isVip && !authStore.isVipExpired"
    class="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium text-white"
    style="background: #238636;"
  >
    VIP
  </span>
</template>
