<script setup lang="ts">
import { onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { useHistory } from './useHistory'
import HistoryGridReadOnly from './HistoryGridReadOnly.vue'

const router = useRouter()
const { list, loading, hasMore, expandedId, currentDetail, detailLoading, loadList, toggleDetail, loadMore } = useHistory()

function formatLocalTime(isoString: string): string {
  const d = new Date(isoString)
  return d.toLocaleString('zh-CN', {
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hour12: false,
  })
}

function parseTargetNames(json: string): string[] {
  try {
    return JSON.parse(json)
  } catch {
    return []
  }
}

function parseDrugNames(json: string): Array<{ key: string; name: string }> {
  try {
    return JSON.parse(json)
  } catch {
    return []
  }
}

function parseGridData(json: string): Record<string, string> {
  try {
    return JSON.parse(json)
  } catch {
    return {}
  }
}

onMounted(() => {
  loadList()
})
</script>

<template>
  <div class="h-screen flex flex-col" style="background: #0d1117;">
    <!-- 头部 -->
    <header class="flex items-center px-4 py-3" style="border-bottom: 1px solid #30363d;">
      <button
        class="text-sm px-3 py-1 rounded transition-colors"
        style="color: #8b949e;"
        @mouseenter="($event.currentTarget as HTMLElement).style.color = '#58a6ff'"
        @mouseleave="($event.currentTarget as HTMLElement).style.color = '#8b949e'"
        @click="router.push('/lobby')"
      >
        &larr; 返回大厅
      </button>
      <h1 class="flex-1 text-center text-base font-medium" style="color: #e0e0e0;">历史记录</h1>
      <div class="w-[72px]"></div>
    </header>

    <!-- 列表区域 -->
    <main class="flex-1 overflow-y-auto p-4">
      <!-- 空状态 -->
      <div
        v-if="!loading && list.length === 0"
        class="flex items-center justify-center h-full"
      >
        <p style="color: #8892a0;">暂无历史记录</p>
      </div>

      <!-- 列表 -->
      <div v-else class="space-y-2 max-w-3xl mx-auto">
        <div
          v-for="item in list"
          :key="item.id"
          class="rounded-lg cursor-pointer transition-colors"
          style="background: #161b22; border: 1px solid #30363d;"
          @click="toggleDetail(item.id)"
        >
          <!-- 条目概要 -->
          <div class="px-4 py-3">
            <div class="flex items-center gap-4 text-sm">
              <span style="color: #e0e0e0;">{{ formatLocalTime(item.timestamp) }}</span>
              <span style="color: #8892a0;">房间 {{ item.roomId }}</span>
            </div>
            <p class="mt-1 text-xs" style="color: #8892a0;">
              {{ parseTargetNames(item.targetNames).join(', ') }}
            </p>
          </div>

          <!-- 展开详情 -->
          <div
            v-if="expandedId === item.id"
            class="px-4 pb-4"
            style="border-top: 1px solid #30363d;"
          >
            <div v-if="detailLoading" class="py-4 text-center text-xs" style="color: #8892a0;">
              加载中...
            </div>
            <div v-else-if="currentDetail" class="pt-3">
              <HistoryGridReadOnly
                :grid-data="parseGridData(currentDetail.gridData)"
                :targets="parseTargetNames(currentDetail.targetNames)"
                :drugs="parseDrugNames(currentDetail.drugNames)"
              />
            </div>
            <div v-else class="py-4 text-center text-xs" style="color: #f85149;">
              数据损坏，无法显示
            </div>
          </div>
        </div>

        <!-- 加载更多 -->
        <div v-if="hasMore" class="text-center py-4">
          <button
            class="text-sm px-4 py-2 rounded transition-colors"
            style="color: #58a6ff; border: 1px solid #30363d;"
            :disabled="loading"
            @click="loadMore"
          >
            {{ loading ? '加载中...' : '加载更多' }}
          </button>
        </div>
      </div>

      <!-- 首次加载状态 -->
      <div
        v-if="loading && list.length === 0"
        class="flex items-center justify-center h-full"
      >
        <p style="color: #8892a0;">加载中...</p>
      </div>
    </main>
  </div>
</template>
