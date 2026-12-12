import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import { apiGet } from '../../shared/api/client'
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
}

// Provisional hasta tener el cliente generado desde OpenAPI.
interface MeResponse {
  name: string
  role: Role
}

interface SessionContextValue {
  session: Session | null
  enterDemo: (role: Role) => void
  signInWithCore: () => Promise<void>
  signOut: () => void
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

  const signInWithCore = useCallback(async () => {
    const me = await apiGet<MeResponse>('/me')
    setSession({ mode: 'core', role: me.role, name: me.name })
  }, [])

  const signOut = useCallback(() => {
    try {
      window.sessionStorage.removeItem(DEMO_KEY)
    } catch {
      /* nada que limpiar */
    }
    setSession(null)
  }, [])

  const value = useMemo(
    () => ({ session, enterDemo, signInWithCore, signOut }),
    [session, enterDemo, signInWithCore, signOut],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}

export function useSession(): SessionContextValue {
  const context = useContext(SessionContext)
  if (!context) throw new Error('useSession debe usarse dentro de SessionProvider')
  return context
}
