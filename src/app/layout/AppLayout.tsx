import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { AssistantPanel } from '../../features/assistant/AssistantPanel'
import { AssistantProvider } from '../../features/assistant/AssistantProvider'
import { GlassDock } from '../../features/assistant/GlassDock'
import { canVisit, useSession } from '../../features/auth/session'
import {
  CommandSearch,
  CommandSearchProvider,
  CommandSearchTrigger,
} from '../../features/command-search/CommandSearch'
import { useDashboard } from '../../features/dashboard/useDashboard'
import { ChevronRightIcon } from '../../shared/components/icons'
import { formatBogotaDateTime } from '../../shared/formatters'
import './AppLayout.css'
import { OfflineBanner } from '../../shared/components/OfflineBanner'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'

const LEFT_LINKS = [
  { to: '/dashboard', label: 'Inicio' },
  { to: '/recommendations', label: 'Recomendaciones' },
  { to: '/materials', label: 'Materiales' },
  { to: '/simulations', label: 'Simulaciones' },
]
const RIGHT_LINKS = [
  { to: '/purchase-orders', label: 'Órdenes' },
  { to: '/suppliers', label: 'Proveedores' },
  { to: '/maintenance', label: 'Mantenimiento' },
  { to: '/procurement', label: 'Abastecimiento' },
]
const ALL_LINKS = [...LEFT_LINKS, ...RIGHT_LINKS]

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join('')
}

function MenuIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  )
}

function CloseIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

function SignOutIcon() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <path d="M16 17l5-5-5-5" />
      <path d="M21 12H9" />
    </svg>
  )
}

function StatusPill({ tone, children }: { tone: 'ok' | 'demo' | 'warn'; children: string }) {
  return (
    <span className={`status-pill status-pill--${tone}`} role="status">
      <span className="status-pill__dot" aria-hidden="true" />
      {children}
    </span>
  )
}

function LayoutBody() {
  const { session, signOut, logoutError } = useSession()
  const { data, isError } = useDashboard()
  const online = useOnlineStatus()
  const { pathname } = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)
  const menuButtonRef = useRef<HTMLButtonElement>(null)
  const closeButtonRef = useRef<HTMLButtonElement>(null)
  const wasOpenRef = useRef(false)

  const dashboard = data?.data
  let status: ReactStatus = null
  if (!online) status = { tone: 'warn', text: 'Sin conexión' }
  else if (isError && !data?.isDemo) status = { tone: 'warn', text: 'Sin actualizar' }
  else if (!data?.isDemo && dashboard?.freshness === 'stale') status = { tone: 'warn', text: 'Datos desactualizados' }
  else if (!data?.isDemo && dashboard) status = { tone: 'ok', text: 'Datos actualizados' }

  const cutoffText = dashboard ? `Corte ${formatBogotaDateTime(dashboard.asOf)} · Fuente Core` : ''

  // Cierra el cajón móvil automáticamente al cambiar de ruta.
  useEffect(() => {
    setDrawerOpen(false)
  }, [pathname])

  // Cierra el cajón si el viewport pasa a escritorio.
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(min-width: 961px)')
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setDrawerOpen(false)
    }
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Gestiona foco, tecla Escape y bloqueo de scroll cuando el cajón móvil está abierto.
  useEffect(() => {
    if (!drawerOpen) {
      if (wasOpenRef.current) {
        wasOpenRef.current = false
        menuButtonRef.current?.focus()
      }
      return
    }
    wasOpenRef.current = true
    closeButtonRef.current?.focus()

    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        event.preventDefault()
        setDrawerOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = prevOverflow
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [drawerOpen])

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="topbar">
          <div className="topbar__inner">
            <span className="topbar__cutoff eyebrow">{cutoffText}</span>
            <div className="topbar__status">{status && <StatusPill tone={status.tone}>{status.text}</StatusPill>}</div>
            <div className="topbar__user">
              {session && (
                <>
                  <CommandSearchTrigger />
                  <span className="topbar__name">{session.name}</span>
                  <span className="role-badge">{session.role}</span>
                  <span className="avatar" aria-hidden="true">{initials(session.name)}</span>
                  <button type="button" className="topbar__signout" onClick={signOut}>
                    <SignOutIcon />
                    <span>Salir</span>
                  </button>
                </>
              )}
            </div>
          </div>
        </div>

        <nav className="mainnav" aria-label="Principal">
          <div className="mainnav__inner">
            <div className="mainnav__group">
              {LEFT_LINKS.filter(link=>canVisit(session,link.to)).map((link) => (
                <NavLink key={link.to} to={link.to} className="mainnav__link">
                  <span>{link.label}</span>
                </NavLink>
              ))}
            </div>
            <Link to="/dashboard" className="mainnav__brand">
              <img src="/previa-logo.webp" alt="PrevIA" width="136" height="44" />
            </Link>
            <div className="mainnav__group">
              {RIGHT_LINKS.map((link) => (
                <NavLink key={link.to} to={link.to} className="mainnav__link">
                  <span>{link.label}</span>
                </NavLink>
              ))}
            </div>
          </div>
        </nav>

        <div className="mobile-header">
          <div className="mobile-header__brand">
            <Link to="/dashboard" className="mobile-header__logo">
              <img src="/previa-logo.webp" alt="PrevIA" width="104" height="34" />
            </Link>
            {status && (
              <span
                className={`mobile-header__status-dot mobile-header__status-dot--${status.tone}`}
                title={status.text}
                aria-label={status.text}
              />
            )}
          </div>
          <div className="mobile-header__actions">
            {session && <CommandSearchTrigger className="mobile-header__search" />}
            <button
              ref={menuButtonRef}
              type="button"
              className="mobile-header__menu-btn"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={drawerOpen ? 'Cerrar menú de navegación' : 'Abrir menú de navegación'}
              onClick={() => setDrawerOpen((prev) => !prev)}
            >
              {drawerOpen ? <CloseIcon /> : <MenuIcon />}
            </button>
          </div>
        </div>
      </header>

      <OfflineBanner />
      {logoutError && <p role="alert">{logoutError}</p>}

      {drawerOpen && (
        <div
          className="mobile-drawer-backdrop"
          onClick={(event) => {
            if (event.target === event.currentTarget) setDrawerOpen(false)
          }}
        >
          <div
            id="mobile-nav-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Menú de navegación"
            className="mobile-drawer"
          >
            <div className="mobile-drawer__head">
              <Link
                to="/dashboard"
                className="mobile-drawer__logo"
                onClick={() => setDrawerOpen(false)}
              >
                <img src="/previa-logo.webp" alt="PrevIA" width="104" height="34" />
              </Link>
              <button
                ref={closeButtonRef}
                type="button"
                className="mobile-drawer__close"
                aria-label="Cerrar menú"
                onClick={() => setDrawerOpen(false)}
              >
                <CloseIcon />
              </button>
            </div>

            {session && (
              <div className="mobile-drawer__session">
                <div className="mobile-drawer__user">
                  <span className="avatar" aria-hidden="true">{initials(session.name)}</span>
                  <div className="mobile-drawer__user-info">
                    <span className="mobile-drawer__user-name">{session.name}</span>
                    <span className="role-badge">{session.role}</span>
                  </div>
                </div>
                {(status || cutoffText) && (
                  <div className="mobile-drawer__freshness">
                    {status && <StatusPill tone={status.tone}>{status.text}</StatusPill>}
                    {cutoffText && <span className="eyebrow mobile-drawer__cutoff">{cutoffText}</span>}
                  </div>
                )}
              </div>
            )}

            <nav className="mobile-drawer__nav" aria-label="Navegación móvil">
              {ALL_LINKS.filter(link=>canVisit(session,link.to)).map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  className="mobile-drawer__link"
                  onClick={() => setDrawerOpen(false)}
                >
                  <span>{link.label}</span>
                  <span className="mobile-drawer__link-arrow" aria-hidden="true">
                    <ChevronRightIcon size={16} />
                  </span>
                </NavLink>
              ))}
            </nav>

            {session && (
              <div className="mobile-drawer__foot">
                <button
                  type="button"
                  className="mobile-drawer__signout"
                  onClick={() => {
                    setDrawerOpen(false)
                    signOut()
                  }}
                >
                  <SignOutIcon />
                  <span>Salir</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <main className="app-main">
        <Outlet />
      </main>

      <GlassDock />
      <AssistantPanel />
      <CommandSearch />
    </div>
  )
}

/** El proveedor del asistente vive aquí: la conversación se conserva al navegar y se borra al salir de la sesión. */
export function AppLayout() {
  return (
    <AssistantProvider>
      <CommandSearchProvider>
        <LayoutBody />
      </CommandSearchProvider>
    </AssistantProvider>
  )
}

type ReactStatus = { tone: 'ok' | 'demo' | 'warn'; text: string } | null
