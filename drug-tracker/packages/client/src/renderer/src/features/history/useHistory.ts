import { ref, computed } from 'vue'

export interface HistoryListItem {
  id: number
  roomId: string
  timestamp: string
  targetNames: string
}

export interface HistoryDetail {
  id: number
  roomId: string
  timestamp: string
  gridData: string
  targetNames: string
  drugNames: string
}

const PAGE_SIZE = 20

export function useHistory() {
  const list = ref<HistoryListItem[]>([])
  const total = ref(0)
  const currentPage = ref(1)
  const loading = ref(false)
  const expandedId = ref<number | null>(null)
  const currentDetail = ref<HistoryDetail | null>(null)
  const detailLoading = ref(false)

  const hasMore = computed(() => list.value.length < total.value)

  async function loadList(page = 1) {
    loading.value = true
    try {
      const result = await window.electron.historyDb.getList(page, PAGE_SIZE)
      if (page === 1) {
        list.value = result.rows
      } else {
        list.value.push(...result.rows)
      }
      total.value = result.total
      currentPage.value = page
    } finally {
      loading.value = false
    }
  }

  async function toggleDetail(id: number) {
    if (expandedId.value === id) {
      expandedId.value = null
      currentDetail.value = null
      return
    }
    expandedId.value = id
    detailLoading.value = true
    try {
      currentDetail.value = await window.electron.historyDb.getDetail(id)
    } finally {
      detailLoading.value = false
    }
  }

  async function loadMore() {
    if (hasMore.value && !loading.value) {
      await loadList(currentPage.value + 1)
    }
  }

  return { list, total, loading, hasMore, expandedId, currentDetail, detailLoading, loadList, toggleDetail, loadMore }
}
