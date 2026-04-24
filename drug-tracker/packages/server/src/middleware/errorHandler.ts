import type { Request, Response, NextFunction } from 'express'
import { logger } from '../config/logger.js'

export class AppError extends Error {
  public readonly code: number
  public readonly error: string

  constructor(code: number, error: string, message: string) {
    super(message)
    this.code = code
    this.error = error
    this.name = 'AppError'
  }
}

export function errorHandler(
  err: Error,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  if (err instanceof AppError) {
    logger.warn('Application error', {
      code: err.code,
      error: err.error,
      message: err.message,
    })
    res.status(err.code).json({
      code: err.code,
      error: err.error,
      message: err.message,
    })
    return
  }

  logger.error('Unhandled error', {
    error: err.message,
    stack: err.stack,
  })

  res.status(500).json({
    code: 500,
    error: 'INTERNAL_ERROR',
    message: 'Internal server error',
  })
}
