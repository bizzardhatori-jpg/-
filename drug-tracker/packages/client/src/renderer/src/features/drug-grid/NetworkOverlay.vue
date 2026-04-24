<template>
  <Transition name="overlay">
    <div
      v-if="isVisible"
      class="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/70"
      role="alert"
      aria-live="assertive"
      data-testid="network-overlay"
    >
      <div class="spinner mb-4" />
      <p class="text-lg text-white/90">{{ overlayText }}</p>
    </div>
  </Transition>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useWebSocket } from '@/shared/composables/useWebSocket'
import { useDrugGridStore } from '@/stores/drugGrid'

const { connectionStatus } = useWebSocket()
const drugGridStore = useDrugGridStore()

const isVisible = computed(() =>
  connectionStatus.value === 'reconnecting' ||
  connectionStatus.value === 'disconnected' ||
  drugGridStore.isSyncing,
)

const overlayText = computed(() => {
  if (connectionStatus.value !== 'connected') return '网络断开，正在重连...'
  if (drugGridStore.isSyncing) return '正在同步数据...'
  return ''
})
</script>

<style scoped>
.overlay-enter-active {
  transition: opacity 80ms ease-in;
}
.overlay-leave-active {
  transition: opacity 350ms ease-out;
}
.overlay-enter-from,
.overlay-leave-to {
  opacity: 0;
}

@media (prefers-reduced-motion: reduce) {
  .overlay-enter-active,
  .overlay-leave-active {
    transition: none;
  }
}

.spinner {
  width: 40px;
  height: 40px;
  border: 3px solid rgba(88, 166, 255, 0.2);
  border-top-color: #58a6ff;
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
