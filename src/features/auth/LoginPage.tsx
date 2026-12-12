import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ROLES, type Role } from '../../shared/types/roles'
import { DotWave } from './DotWave'
import { useSession } from './session'
import './LoginPage.css'

export function LoginPage() {
  const { session, enterDemo, signInWithCore } = useSession()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/dashboard'
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  if (session) return <Navigate to={from} replace />

  async function handleSso() {
    if (pending) return
    setPending(true)
    setNotice(null)
    try {
      await signInWithCore()
      navigate(from, { replace: true })
    } catch {
      setNotice('No pudimos validar tu sesión corporativa. Inténtalo de nuevo o entra en modo demo.')
    } finally {
      setPending(false)
    }
  }

  function handleDemo(role: Role) {
    enterDemo(role)
    navigate(from, { replace: true })
  }

  return (
    <main className="login">
      <DotWave className="login__dots" />
      <div className="login__side login__side--left reveal">
        <span className="login__index">01</span>
        <h2>Predecir</h2>
        <p>Demanda, plazos e incertidumbre por material.</p>
      </div>

      <div className="login__center">
        <section className="login__card reveal-scale" aria-labelledby="login-title">
          <img className="login__logo" src="/previa-logo.webp" alt="" width="280" height="91" />
          <h1 id="login-title" className="sr-only">PrevIA</h1>
          <p className="login__tagline">Inventarios inteligentes de repuestos críticos</p>
          <hr className="login__rule" />

          <button type="button" className="login__sso" onClick={handleSso} disabled={pending} aria-busy={pending}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
              <rect x="4" y="11" width="16" height="10" rx="2" />
              <path d="M8 11V8a4 4 0 0 1 8 0v3" />
            </svg>
            {pending ? 'Validando…' : 'Continuar con SSO corporativo'}
          </button>
          {notice && (
            <p className="login__notice" role="alert">
              {notice}
            </p>
          )}

          <div className="login__divider">
            <span className="eyebrow">Modo demo · entrar como</span>
          </div>
          <div className="login__roles">
            {ROLES.map((role) => (
              <button
                key={role.id}
                type="button"
                className={`role-chip${role.id === 'ADIN' ? ' role-chip--suggested' : ''}`}
                onClick={() => handleDemo(role.id)}
              >
                <span className="role-chip__id">{role.id}</span>
                <span className="role-chip__area">{role.area}</span>
              </button>
            ))}
          </div>
        </section>
      </div>

      <div className="login__side login__side--right reveal reveal-stagger-1">
        <span className="login__index">02</span>
        <h2>Actuar</h2>
        <p>Comprar, acelerar o revisar con evidencia.</p>
      </div>
    </main>
  )
}
