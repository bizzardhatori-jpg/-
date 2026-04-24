import { describe, it, expect } from 'vitest'

describe('shared package import', () => {
  it('should import @drug-tracker/shared without error', async () => {
    const shared = await import('@drug-tracker/shared')
    expect(shared).toBeDefined()
  })
})
