/** Cuerpo de error de Core (409/422): forma provisional hasta contracts-v1.0.0. */
export interface ApiErrorDetails {
  /** Versión vigente en el servidor cuando hay conflicto (409). */
  currentVersion?: number
  /** Errores por campo (422). */
  fields?: Record<string, string>
  message?: string
}

export class ApiError extends Error {
  readonly status: number
  readonly details?: ApiErrorDetails

  constructor(status: number, message?: string, details?: ApiErrorDetails) {
    super(message ?? `Solicitud fallida (${status})`)
    this.name = 'ApiError'
    this.status = status
    this.details = details
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError
}
