import { ref } from 'vue'

interface ConfirmOptions {
  title: string
  message: string
  confirmText?: string
  confirmVariant?: 'danger' | 'primary'
}

const isOpen = ref(false)
const options = ref<ConfirmOptions>({ title: '', message: '' })
let resolvePromise: ((value: boolean) => void) | null = null

export function useConfirmDialog() {
  function confirm(opts: ConfirmOptions): Promise<boolean> {
    // 补丁 1：拦截并发调用，防止 Promise 悬挂
    if (isOpen.value) return Promise.resolve(false)

    options.value = opts
    isOpen.value = true

    // Escape 监听内聚到 composable，弹窗关闭时自动清理
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel()
    }
    window.addEventListener('keydown', handleEsc)

    return new Promise<boolean>((resolve) => {
      resolvePromise = (val: boolean) => {
        window.removeEventListener('keydown', handleEsc)
        resolve(val)
      }
    })
  }

  function handleConfirm() {
    isOpen.value = false
    resolvePromise?.(true)
    resolvePromise = null
  }

  function handleCancel() {
    isOpen.value = false
    resolvePromise?.(false)
    resolvePromise = null
  }

  return { isOpen, options, confirm, handleConfirm, handleCancel }
}
