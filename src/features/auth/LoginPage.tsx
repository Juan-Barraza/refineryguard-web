import { useState } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { ROLES, type Role } from '../../shared/types/roles'
import { DotWave } from './DotWave'
import { useSession } from './session'
import './LoginPage.css'

const coreDemoUsers: Record<Role, string> = {
  ADMIN: 'admin',
  ADIN: 'adin',
  ENGINEERING: 'ingenieria',
  PROCUREMENT: 'compras',
  WAREHOUSE: 'bodega',
  MAINTENANCE: 'mantenimiento',
  MANAGER: 'gerente',
  AUDITOR: 'auditor',
}

const publicDemoPassword = 'DemoCore2026'

export function LoginPage() {
  const { session, enterDemo, signInWithCore } = useSession()
  const navigate = useNavigate()
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/dashboard'
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  if (session) return <Navigate to={from} replace />

  async function handleLogin(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    if (pending) return
    setPending(true)
    setNotice(null)
    try {
      await signInWithCore(String(form.get('identifier')), String(form.get('password')))
      navigate(from, { replace: true })
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No pudimos iniciar la sesión.')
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
          <h1 id="login-title" className="sr-only">
            PrevIA
          </h1>
          <p className="login__tagline">Inventarios inteligentes de repuestos críticos</p>
          <hr className="login__rule" />

          <form onSubmit={handleLogin} className="login__credentials">
            <input
              name="identifier"
              aria-label="Usuario o correo"
              placeholder="Usuario o correo"
              autoComplete="username"
              required
            />
            <input
              name="password"
              aria-label="Contraseña"
              placeholder="Contraseña"
              type="password"
              autoComplete="current-password"
              required
            />
            <button type="submit" className="login__sso" disabled={pending} aria-busy={pending}>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                aria-hidden="true"
              >
                <rect x="4" y="11" width="16" height="10" rx="2" />
                <path d="M8 11V8a4 4 0 0 1 8 0v3" />
              </svg>
              {pending ? 'Validando…' : 'Iniciar sesión'}
            </button>
          </form>
          {notice && (
            <p className="login__notice" role="alert">
              {notice}
            </p>
          )}

          <details className="login__demo-accounts">
            <summary>Cuentas del hackatón para Core</summary>
            <p>Contraseña de demo para todos los roles <code>{publicDemoPassword}</code></p>
            <dl>
              {ROLES.map(({ id, area }) => (
                <div key={id}>
                  <dt>{area} <span>({id})</span></dt>
                  <dd><code>{coreDemoUsers[id]}</code></dd>
                </div>
              ))}
            </dl>
          </details>

          <div className="login__divider">
            <span className="eyebrow">Modo demo · entrar como</span>
          </div>
          <div className="login__roles">
            {ROLES.map((role) => (
              <button
                key={role.id}
                type="button"
                className={`role-chip${role.id === 'ADIN' ? ' role-chip--suggested' : ''}`}
                disabled={pending}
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
