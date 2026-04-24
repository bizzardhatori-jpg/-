<script setup lang="ts">
import { computed } from 'vue'
import { useAuthStore } from '@/stores/auth'
import VipStatusBadge from '@/shared/components/VipStatusBadge.vue'

const authStore = useAuthStore()

const initial = computed(() => {
  const name = authStore.user?.username
  return name ? name.charAt(0).toUpperCase() : '?'
})
</script>

<template>
  <div>
    <!-- 头像 -->
    <div
      class="w-16 h-16 rounded-full flex items-center justify-center text-2xl font-bold mb-3"
      style="background: #161b22; border: 2px solid #30363d; color: #e6edf3;"
    >
      {{ initial }}
    </div>
    <!-- 用户名 -->
    <p class="text-base font-semibold mb-1" style="color: #e6edf3;">
      {{ authStore.user?.username || '未知用户' }}
    </p>
    <!-- VIP 徽章 -->
    <VipStatusBadge />
    <!-- VIP 剩余天数 -->
    <p
      v-if="authStore.isVip && !authStore.isVipExpired"
      class="text-xs mt-1"
      style="color: #8b949e;"
    >
      {{ authStore.vipDisplayStatus }}
    </p>
    <p
      v-else-if="authStore.isVipExpired"
      class="text-xs mt-1"
      style="color: #f44336;"
    >
      已过期
    </p>
  </div>
</template>
