import { describe, it, expect, beforeEach } from 'vitest'
import { getIO, setIO } from './socketInstance.js'

describe('socketInstance', () => {
  it('should throw when getIO() is called before setIO()', () => {
    expect(() => getIO()).toThrow('Socket.io not initialized. Call setIO() first.')
  })

  it('should return io instance after setIO() is called', () => {
    const fakeIO = { emit: () => {} } as never
    setIO(fakeIO)
    expect(getIO()).toBe(fakeIO)
  })
})
