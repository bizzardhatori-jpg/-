<script setup lang="ts">
import { useOperationLog } from './useOperationLog'

const { logs } = useOperationLog()

function formatTime(date: Date): string {
  return date.toTimeString().slice(0, 8)
}

function formatDelta(delta: number): string {
  return delta > 0 ? '+1' : '-1'
}
</script>

<template>
  <div data-testid="operation-log" aria-live="polite" aria-relevant="additions" class="flex flex-col gap-0.5 overflow-y-auto max-h-full">
    <div
      v-for="(log, i) in logs"
      :key="i"
      class="text-[12px] leading-[1.4] text-[#8892a0] whitespace-nowrap truncate"
      data-testid="log-entry"
    >
      [{{ formatTime(log.timestamp) }}] {{ log.username }} 对 {{ log.targetName }} 记录 {{ log.drugName }}{{ formatDelta(log.delta) }}
    </div>
    <div v-if="logs.length === 0" class="text-[12px] text-[#4a5568]">
      暂无操作记录
    </div>
  </div>
</template>
