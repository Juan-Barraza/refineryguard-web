import { ApiError, type ApiErrorDetails } from '../errors/ApiError'

/** Base URL relativa acordada: el frontend solo habla con Core vía /api/v1. */
export const API_BASE = '/api/v1'

const CSRF_COOKIE = 'XSRF-TOKEN'
const CSRF_HEADER = 'X-XSRF-TOKEN'

async function networkSafe(request: Promise<Response>): Promise<Response> {
  try {
    return await request
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    throw new ApiError(0, 'No hay conexión con el servidor')
  }
}

/** Lee el token CSRF de la cookie que entrega Core (doble envío). Único punto de acceso. */
function readCsrfToken(): string | null {
  const match = document.cookie.split('; ').find((part) => part.startsWith(`${CSRF_COOKIE}=`))
  return match ? decodeURIComponent(match.slice(CSRF_COOKIE.length + 1)) : null
}

async function readBody(response: Response): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    return undefined
  }
}

function toDetails(body: unknown): ApiErrorDetails | undefined {
  return body && typeof body === 'object' ? (body as ApiErrorDetails) : undefined
}

export async function apiGet<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await networkSafe(
    fetch(`${API_BASE}${path}`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
      signal,
    }),
  )

  if (!response.ok) throw new ApiError(response.status)

  const body = await readBody(response)
  if (body === undefined) throw new ApiError(response.status, 'Respuesta inválida del servidor')
  return body as T
}

/** Mutaciones: cookie de sesión + token CSRF en la cabecera. Pasa el cuerpo de 409/422 al error. */
export async function apiPost<T>(
  path: string,
  payload: unknown,
  signal?: AbortSignal,
  extraHeaders?: Record<string, string>,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', 'Content-Type': 'application/json', ...extraHeaders }
  const csrf = readCsrfToken()
  if (csrf) headers[CSRF_HEADER] = csrf

  const response = await networkSafe(
    fetch(`${API_BASE}${path}`, {
      method: 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(payload),
      signal,
    }),
  )

  if (!response.ok) {
    const details = response.status === 409 || response.status === 422 ? toDetails(await readBody(response)) : undefined
    throw new ApiError(response.status, details?.message, details)
  }

  const body = await readBody(response)
  if (body === undefined) throw new ApiError(response.status, 'Respuesta inválida del servidor')
  return body as T
}
