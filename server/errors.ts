import type { ApiErrorCode } from '../shared/schemas.js'

export class AppError extends Error {
  readonly status: 400 | 401 | 403 | 404 | 409 | 422 | 429 | 500
  readonly code: ApiErrorCode
  constructor(status: AppError['status'], code: ApiErrorCode, message: string = code) {
    super(message)
    this.status = status
    this.code = code
  }
}
