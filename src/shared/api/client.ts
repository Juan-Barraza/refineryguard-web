import { ApiError, type ApiErrorDetails } from '../errors/ApiError'

/** Base URL relativa acordada: el frontend solo habla con Core vía /api/v1. */
export const API_BASE = '/api/v1'

let csrf: string | null = null
export function setCsrf(token: string | null) {
  csrf = token
}

async function networkSafe(request: Promise<Response>): Promise<Response> {
  try {
    return await request
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'AbortError') throw cause
    throw new ApiError(0, 'No hay conexión con el servidor')
  }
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

async function request<T>(
  path: string,
  method: string,
  payload?: unknown,
  signal?: AbortSignal,
  extra?: Record<string, string>,
): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json', ...extra }
  if (payload !== undefined) headers['Content-Type'] = 'application/json'
  if (csrf && method !== 'GET' && path !== '/login') headers['X-CSRF-Token'] = csrf
  const response = await networkSafe(
    fetch(API_BASE + path, {
      method,
      headers,
      credentials: 'same-origin',
      signal,
      body: JSON.stringify(payload),
    }),
  )
  if (response.status === 204) return undefined as T
  const body = await readBody(response)
  if (!response.ok) {
    if (response.status === 401 && !signal?.aborted && path !== '/login')
      window.dispatchEvent(new Event('core:expired'))
    const details = toDetails(body)
    throw new ApiError(response.status, details?.message, details)
  }
  if (body === undefined) throw new ApiError(response.status, 'Respuesta inválida del servidor')
  return body as T
}

export const apiGet = <T>(path: string, signal?: AbortSignal) => request<T>(path, 'GET', undefined, signal)
export const apiPost = <T>(path: string, payload: unknown, signal?: AbortSignal, headers?: Record<string, string>) =>
  request<T>(path, 'POST', payload, signal, headers)
export const apiPatch = <T>(path: string, payload: unknown) => request<T>(path, 'PATCH', payload)
export const keyHeader = (key = crypto.randomUUID() as string) => ({ 'Idempotency-Key': key })

export interface Page<T> {
  total: number
  items: T[]
  page: number
  page_size: number
}

export async function allPages<T>(path: string, signal?: AbortSignal) {
  const rows: T[] = []
  const base = path + (path.includes('?') ? '&' : '?') + 'page_size=100&page='
  for (let page = 1; ; page++) {
    const result = await apiGet<Page<T>>(base + page, signal)
    rows.push(...result.items)
    if (rows.length >= result.total || !result.items.length) return rows
  }
}
