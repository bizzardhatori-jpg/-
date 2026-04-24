import { describe, it, expect } from 'vitest'
import { AppError } from './errorHandler.js'

describe('AppError', () => {
  it('should create an AppError with correct properties', () => {
    const error = new AppError(404, 'NOT_FOUND', 'Resource not found')

    expect(error).toBeInstanceOf(Error)
    expect(error).toBeInstanceOf(AppError)
    expect(error.code).toBe(404)
    expect(error.error).toBe('NOT_FOUND')
    expect(error.message).toBe('Resource not found')
    expect(error.name).toBe('AppError')
  })

  it('should create a 500 internal error', () => {
    const error = new AppError(500, 'INTERNAL_ERROR', 'Something went wrong')

    expect(error.code).toBe(500)
    expect(error.error).toBe('INTERNAL_ERROR')
    expect(error.message).toBe('Something went wrong')
  })
})

describe('errorHandler', () => {
  it('should handle AppError and return structured response', async () => {
    const { errorHandler } = await import('./errorHandler.js')
    const err = new AppError(400, 'BAD_REQUEST', 'Invalid input')
    let statusCode = 0
    let jsonBody: Record<string, unknown> = {}

    const mockRes = {
      status(code: number) {
        statusCode = code
        return this
      },
      json(body: Record<string, unknown>) {
        jsonBody = body
      },
    }

    errorHandler(err, {} as never, mockRes as never, (() => {}) as never)

    expect(statusCode).toBe(400)
    expect(jsonBody).toEqual({
      code: 400,
      error: 'BAD_REQUEST',
      message: 'Invalid input',
    })
  })

  it('should handle generic Error and return 500', async () => {
    const { errorHandler } = await import('./errorHandler.js')
    const err = new Error('unexpected failure')
    let statusCode = 0
    let jsonBody: Record<string, unknown> = {}

    const mockRes = {
      status(code: number) {
        statusCode = code
        return this
      },
      json(body: Record<string, unknown>) {
        jsonBody = body
      },
    }

    errorHandler(err, {} as never, mockRes as never, (() => {}) as never)

    expect(statusCode).toBe(500)
    expect(jsonBody).toEqual({
      code: 500,
      error: 'INTERNAL_ERROR',
      message: 'Internal server error',
    })
  })
})
