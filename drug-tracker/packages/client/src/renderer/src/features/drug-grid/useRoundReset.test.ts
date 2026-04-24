import { describe, it, expect } from 'vitest'
import { useRoundReset } from './useRoundReset'

describe('useRoundReset', () => {
  it('startReset sets isResetting to true', () => {
    const { isResetting, startReset, endReset } = useRoundReset()
    endReset() // ensure clean state
    startReset()
    expect(isResetting.value).toBe(true)
  })

  it('endReset sets isResetting to false', () => {
    const { isResetting, startReset, endReset } = useRoundReset()
    startReset()
    endReset()
    expect(isResetting.value).toBe(false)
  })

  it('multiple calls return the same isResetting ref (singleton)', () => {
    const a = useRoundReset()
    const b = useRoundReset()
    a.startReset()
    expect(b.isResetting.value).toBe(true)
    b.endReset()
    expect(a.isResetting.value).toBe(false)
  })
})
