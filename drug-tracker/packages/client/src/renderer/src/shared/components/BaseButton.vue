<script setup lang="ts">
withDefaults(defineProps<{
  variant?: 'primary' | 'secondary' | 'text'
  disabled?: boolean
  loading?: boolean
  size?: 'sm' | 'md'
}>(), {
  variant: 'primary',
  disabled: false,
  loading: false,
  size: 'md'
})
</script>

<template>
  <button
    :disabled="disabled || loading"
    class="inline-flex items-center justify-center gap-2 font-medium transition-colors duration-150"
    :class="[
      size === 'sm' ? 'px-3 py-1 text-xs rounded' : 'px-4 py-2 text-sm rounded-md',
      (disabled || loading) ? 'opacity-50 cursor-not-allowed pointer-events-none' : '',
      variant === 'secondary' ? 'bg-transparent border' : '',
      variant === 'text' ? 'bg-transparent border-none' : '',
    ]"
    :style="{
      ...(variant === 'primary'
        ? { background: '#238636', color: '#fff' }
        : variant === 'secondary'
          ? { borderColor: '#30363d', color: '#c9d1d9', background: 'transparent' }
          : { color: '#8b949e', background: 'transparent' }),
    }"
    @mouseenter="($event.currentTarget as HTMLButtonElement).style.background =
      variant === 'primary' ? '#2ea043' :
      variant === 'secondary' ? 'rgba(48,54,61,0.3)' :
      'transparent'"
    @mouseleave="($event.currentTarget as HTMLButtonElement).style.background =
      variant === 'primary' ? '#238636' : 'transparent'"
  >
    <svg v-if="loading" class="animate-spin h-4 w-4" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" class="opacity-25" />
      <path d="M4 12a8 8 0 018-8" stroke="currentColor" stroke-width="3" stroke-linecap="round" class="opacity-75" />
    </svg>
    <slot />
  </button>
</template>
