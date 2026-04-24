<script setup lang="ts">
import { toasts } from '@/shared/composables/useToast'

const colorMap: Record<string, string> = {
  success: 'bg-[#238636]',
  error: 'bg-[#f44336]',
  info: 'bg-[#58a6ff]'
}
</script>

<template>
  <div class="fixed top-4 left-1/2 -translate-x-1/2 z-50 flex flex-col gap-2 pointer-events-none">
    <TransitionGroup
      enter-active-class="transition-all duration-300 ease-out"
      enter-from-class="-translate-y-4 opacity-0"
      enter-to-class="translate-y-0 opacity-100"
      leave-active-class="transition-all duration-200 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-for="toast in toasts"
        :key="toast.id"
        :class="[
          'px-4 py-3 rounded-lg text-white text-sm font-medium shadow-lg pointer-events-auto min-w-[200px] max-w-[400px] text-center',
          colorMap[toast.type]
        ]"
      >
        {{ toast.message }}
      </div>
    </TransitionGroup>
  </div>
</template>
