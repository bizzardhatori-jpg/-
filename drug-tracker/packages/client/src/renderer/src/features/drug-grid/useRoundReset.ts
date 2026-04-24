import { ref } from 'vue'

const isResetting = ref(false)

export function useRoundReset() {
  function startReset() { isResetting.value = true }
  function endReset() { isResetting.value = false }
  return { isResetting, startReset, endReset }
}
