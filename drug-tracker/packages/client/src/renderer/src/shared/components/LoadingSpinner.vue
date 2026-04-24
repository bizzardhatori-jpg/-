<script setup lang="ts">
withDefaults(defineProps<{
  message?: string
}>(), {
  message: '加载中...'
})
</script>

<template>
  <div class="fixed inset-0 z-40 flex flex-col items-center justify-center" style="background: #0d1117;">
    <div class="spinner mb-4" />
    <p class="text-sm" style="color: #8b949e;">{{ message }}</p>
  </div>
</template>

<style scoped>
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
