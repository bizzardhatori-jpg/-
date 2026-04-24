import { ref } from 'vue'

export interface OperationLogEntry {
  timestamp: Date
  username: string
  targetName: string
  drugName: string
  delta: 1 | -1
}

const MAX_LOGS = 5
const logs = ref<OperationLogEntry[]>([])

export function useOperationLog() {
  function addLog(entry: OperationLogEntry) {
    logs.value.push(entry)
    if (logs.value.length > MAX_LOGS) {
      logs.value = logs.value.slice(-MAX_LOGS)
    }
  }

  function clearLogs() {
    logs.value = []
  }

  return { logs, addLog, clearLogs }
}
