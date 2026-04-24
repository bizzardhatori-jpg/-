<template>
  <div class="overflow-x-auto">
    <table class="border-collapse text-sm">
      <thead>
        <tr>
          <th class="px-2 py-1 text-secondary text-xs"></th>
          <th
            v-for="drug in drugs"
            :key="drug.key"
            class="px-2 py-1 text-secondary text-xs text-center min-w-[48px]"
          >
            {{ drug.name }}
          </th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="(target, tIdx) in targets" :key="tIdx">
          <td class="px-2 py-1 text-secondary text-xs whitespace-nowrap">{{ target }}</td>
          <td
            v-for="drug in drugs"
            :key="drug.key"
            class="px-2 py-1 text-center bg-cell border border-grid min-w-[48px]"
          >
            <span class="text-data font-mono tabular-nums">
              {{ getCellValue(tIdx, drug.key) }}
            </span>
          </td>
        </tr>
      </tbody>
    </table>
  </div>
</template>

<script setup lang="ts">
const props = defineProps<{
  gridData: Record<string, string>
  targets: string[]
  drugs: Array<{ key: string; name: string }>
}>()

function getCellValue(targetIndex: number, drugKey: string): number {
  const val = props.gridData[`${targetIndex}:${drugKey}`]
  return val ? parseInt(val, 10) || 0 : 0
}
</script>
