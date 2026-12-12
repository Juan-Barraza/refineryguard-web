import { createContext, useCallback, useContext, useMemo, useEffect, useState, type ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { apiGet, apiPost, setCsrf } from '../../shared/api/client'
import { ROLES, type Role } from '../../shared/types/roles'

/**
 * Sesión de la interfaz.
 * - `core`: sesión real validada con GET /api/v1/me (cookie segura, sin tokens en el navegador).
 * - `demo`: modo demostración; usa datos de ejemplo marcados como demo y nunca llama a Core.
 */
export interface Session {
  mode: 'core' | 'demo'
  role: Role
  name: string
  permissions?: string[]
}

interface MeResponse {
  display_name: string
  csrf_token: string
  permissions: string[]
  role: Role
}

interface SessionContextValue {
  session: Session | null
  enterDemo: (role: Role) => void
  signInWithCore: (identifier: string, password: string) => Promise<void>
  signOut: () => void
  logoutError?: string
}

const DEMO_KEY = 'ecostock.demo-role'
/** Nombre de la persona demo por rol (el mismo nombre aparece en el flujo de aprobación). */
const DEMO_NAMES: Partial<Record<Role, string>> = {
  ADIN: 'Ana Ríos',
  ENGINEERING: 'M. Gómez',
  WAREHOUSE: 'Carlos Mena',
  AUDITOR: 'Sofía León',
}
const DEMO_FALLBACK_NAME = 'Ana Ríos'

function demoName(role: Role): string {
  return DEMO_NAMES[role] ?? DEMO_FALLBACK_NAME
}

const SessionContext = createContext<SessionContextValue | null>(null)

function readDemoSession(): Session | null {
  try {
    const stored = window.sessionStorage.getItem(DEMO_KEY)
    if (stored && ROLES.some((role) => role.id === stored)) {
      return { mode: 'demo', role: stored as Role, name: demoName(stored as Role) }
    }
  } catch {
    /* sessionStorage no disponible */
  }
  return null
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(readDemoSession)

  const enterDemo = useCallback((role: Role) => {
    try {
      window.sessionStorage.setItem(DEMO_KEY, role)
    } catch {
      /* se mantiene solo en memoria */
    }
    setSession({ mode: 'demo', role, name: demoName(role) })
  }, [])

  const cache = useQueryClient()
  const [checking, setChecking] = useState(!session)
  const [logoutError, setLogoutError] = useState<string>()
  const accept = useCallback(
    (me: MeResponse) => {
      cache.clear()
      setCsrf(me.csrf_token)
      setSession({ mode: 'core', role: me.role, name: me.display_name, permissions: me.permissions })
    },
    [cache],
  )

  const clear = useCallback(() => {
    setCsrf(null)
    cache.clear()
    setLogoutError(undefined)
    try {
      window.sessionStorage.removeItem(DEMO_KEY)
    } catch {
      /* sin almacenamiento */
    }
    setSession(null)
  }, [cache])

  useEffect(() => {
    window.addEventListener('core:expired', clear)
    return () => window.removeEventListener('core:expired', clear)
  }, [clear])

  useEffect(() => {
    if (!checking) return
    const controller = new AbortController()
    apiGet<MeResponse>('/me', controller.signal)
      .then((me) => {
        if (!controller.signal.aborted) accept(me)
      })
      .catch(() => {
        /* Una sesión ausente deja el formulario disponible. */
      })
      .finally(() => {
        if (!controller.signal.aborted) setChecking(false)
      })
    return () => controller.abort()
  }, [checking, accept])

  const signInWithCore = useCallback(
    async (identifier: string, password: string) => {
      accept(await apiPost<MeResponse>('/login', { identifier: identifier.trim(), password }))
    },
    [accept],
  )

  const signOut = useCallback(async () => {
    try {
      if (session?.mode === 'core') await apiPost<void>('/logout', undefined)
      clear()
    } catch {
      setLogoutError('No se pudo confirmar la salida. Vuelve a intentarlo.')
    }
  }, [session, clear])

  const value = useMemo(
    () => ({ session, enterDemo, signInWithCore, signOut, logoutError }),
    [session, enterDemo, signInWithCore, signOut, logoutError],
  )

  if (checking) return null
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession debe usarse dentro de SessionProvider')
  return context
}

export function canVisit(session: Session | null, path: string) {
  if (!session) return false
  if (session.mode === 'demo') return true
  if (path.startsWith('/recommendations')) return !!session.permissions?.includes('recommendations:read')
  if (path.startsWith('/simulations')) return !!session.permissions?.includes('policy:simulate')
  return true
}
