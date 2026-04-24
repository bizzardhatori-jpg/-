import { defineStore } from 'pinia'
import { ref, computed } from 'vue'

export const useAppStore = defineStore('app', () => {
  const isCollapse = ref(false)
  const title = ref('药品消耗管理后台')

  const getIsCollapse = computed(() => isCollapse.value)
  const getTitle = computed(() => title.value)

  function toggleCollapse() {
    isCollapse.value = !isCollapse.value
  }

  function setCollapse(value: boolean) {
    isCollapse.value = value
  }

  return {
    isCollapse,
    title,
    getIsCollapse,
    getTitle,
    toggleCollapse,
    setCollapse
  }
})
