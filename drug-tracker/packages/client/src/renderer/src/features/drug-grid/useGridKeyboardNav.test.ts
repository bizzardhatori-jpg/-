import { describe, it, expect } from 'vitest'
import { useGridKeyboardNav } from './useGridKeyboardNav'

function createKeydownEvent(key: string): KeyboardEvent {
  return new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
}

describe('useGridKeyboardNav', () => {
  it('initializes at (0, 0)', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    expect(nav.focusRow.value).toBe(0)
    expect(nav.focusCol.value).toBe(0)
  })

  it('ArrowDown increases focusRow', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    expect(nav.focusRow.value).toBe(1)
  })

  it('ArrowDown does not exceed rowCount()-1', () => {
    const nav = useGridKeyboardNav(() => 3, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    expect(nav.focusRow.value).toBe(2)
  })

  it('ArrowUp decreases focusRow', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    nav.handleKeydown(createKeydownEvent('ArrowUp'))
    expect(nav.focusRow.value).toBe(1)
  })

  it('ArrowUp does not go below 0', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowUp'))
    expect(nav.focusRow.value).toBe(0)
  })

  it('ArrowRight increases focusCol', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    expect(nav.focusCol.value).toBe(1)
  })

  it('ArrowRight does not exceed colCount()-1', () => {
    const nav = useGridKeyboardNav(() => 5, () => 3)
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    expect(nav.focusCol.value).toBe(2)
  })

  it('ArrowLeft decreases focusCol', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    nav.handleKeydown(createKeydownEvent('ArrowLeft'))
    expect(nav.focusCol.value).toBe(1)
  })

  it('ArrowLeft does not go below 0', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('ArrowLeft'))
    expect(nav.focusCol.value).toBe(0)
  })

  it('isFocused returns true for current position', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    expect(nav.isFocused(0, 0)).toBe(true)
    expect(nav.isFocused(1, 0)).toBe(false)
    expect(nav.isFocused(0, 1)).toBe(false)
  })

  it('syncFocus updates focusRow and focusCol', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.syncFocus(3, 4)
    expect(nav.focusRow.value).toBe(3)
    expect(nav.focusCol.value).toBe(4)
    expect(nav.isFocused(3, 4)).toBe(true)
  })

  it('respects dynamic rowCount/colCount changes', () => {
    let rows = 5
    let cols = 6
    const nav = useGridKeyboardNav(() => rows, () => cols)

    // Move to (4, 5) — the max
    nav.syncFocus(4, 5)
    expect(nav.isFocused(4, 5)).toBe(true)

    // Shrink grid
    rows = 3
    cols = 3

    // ArrowDown should not increase beyond new rowCount-1=2
    nav.syncFocus(2, 2)
    nav.handleKeydown(createKeydownEvent('ArrowDown'))
    expect(nav.focusRow.value).toBe(2)

    // ArrowRight should not increase beyond new colCount-1=2
    nav.handleKeydown(createKeydownEvent('ArrowRight'))
    expect(nav.focusCol.value).toBe(2)
  })

  it('unrelated keys are ignored', () => {
    const nav = useGridKeyboardNav(() => 5, () => 6)
    nav.handleKeydown(createKeydownEvent('Enter'))
    nav.handleKeydown(createKeydownEvent('Space'))
    nav.handleKeydown(createKeydownEvent('a'))
    expect(nav.focusRow.value).toBe(0)
    expect(nav.focusCol.value).toBe(0)
  })
})
