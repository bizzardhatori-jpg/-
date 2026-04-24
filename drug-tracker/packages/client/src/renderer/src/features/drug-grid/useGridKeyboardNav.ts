import { ref, type InjectionKey } from 'vue'

export interface GridKeyboardNav {
  focusRow: ReturnType<typeof ref<number>>
  focusCol: ReturnType<typeof ref<number>>
  handleKeydown: (e: KeyboardEvent) => void
  syncFocus: (row: number, col: number) => void
  isFocused: (row: number, col: number) => boolean
}

export const GRID_NAV_KEY: InjectionKey<GridKeyboardNav> = Symbol('gridNav')

export function useGridKeyboardNav(rowCount: () => number, colCount: () => number): GridKeyboardNav {
  const focusRow = ref(0)
  const focusCol = ref(0)

  function handleKeydown(e: KeyboardEvent) {
    switch (e.key) {
      case 'ArrowUp':
        e.preventDefault()
        if (focusRow.value > 0) focusRow.value--
        break
      case 'ArrowDown':
        e.preventDefault()
        if (focusRow.value < rowCount() - 1) focusRow.value++
        break
      case 'ArrowLeft':
        e.preventDefault()
        if (focusCol.value > 0) focusCol.value--
        break
      case 'ArrowRight':
        e.preventDefault()
        if (focusCol.value < colCount() - 1) focusCol.value++
        break
    }
  }

  function syncFocus(row: number, col: number) {
    focusRow.value = row
    focusCol.value = col
  }

  function isFocused(row: number, col: number): boolean {
    return focusRow.value === row && focusCol.value === col
  }

  return { focusRow, focusCol, handleKeydown, syncFocus, isFocused }
}
