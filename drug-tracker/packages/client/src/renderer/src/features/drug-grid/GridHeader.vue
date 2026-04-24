<script setup lang="ts">
import { useConfigStore } from '@/stores/config'

const configStore = useConfigStore()
</script>

<template>
  <div class="flex items-center gap-1">
    <div
      v-for="drug in configStore.activeDrugColumns"
      :key="drug.key"
      role="columnheader"
      data-testid="drug-column"
      class="px-2 py-1 text-xs font-medium text-center rounded"
      style="background: #30363d; color: #e6edf3; min-width: 48px;"
    >
      {{ drug.name }}
    </div>
  </div>
</template>
