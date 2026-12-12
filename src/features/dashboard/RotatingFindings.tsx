import { type KeyboardEvent, useEffect, useState } from 'react'

export interface RotatingFindingsProps {
  findings: string[]
  /** Milisegundos entre cambios automáticos. Por defecto 4800 ms. */
  intervalMs?: number
  ariaLabel?: string
  className?: string
}

function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(() =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    setReduced(query.matches)
    const onChange = (event: MediaQueryListEvent) => setReduced(event.matches)
    query.addEventListener?.('change', onChange)
    return () => query.removeEventListener?.('change', onChange)
  }, [])

  return reduced
}

/**
 * Hallazgos breves rotativos para el centro de la rueda de servicio.
 * Pausa en hover/foco y respeta `prefers-reduced-motion`.
 */
export function RotatingFindings({
  findings,
  intervalMs = 4800,
  ariaLabel = 'Hallazgos del día',
  className = '',
}: RotatingFindingsProps) {
  const items = findings.map((item) => item.trim()).filter(Boolean)
  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const reducedMotion = useReducedMotion()

  const active = items.length > 0 ? Math.min(index, items.length - 1) : 0

  useEffect(() => {
    if (items.length < 2 || paused || reducedMotion || intervalMs <= 0) return
    const timer = window.setInterval(() => {
      setIndex((prev) => (prev + 1) % items.length)
    }, intervalMs)
    return () => window.clearInterval(timer)
  }, [items.length, paused, reducedMotion, intervalMs])

  if (items.length === 0) return null

  const current = items[active]!

  const handleTabKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (items.length < 2) return
    if (event.key === 'ArrowRight') {
      event.preventDefault()
      event.stopPropagation()
      setIndex((active + 1) % items.length)
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault()
      event.stopPropagation()
      setIndex((active - 1 + items.length) % items.length)
    }
  }

  return (
    <div
      className={`rotating-findings${className ? ` ${className}` : ''}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setPaused(false)
        }
      }}
    >
      <div key={active} className="rotating-findings__item" title={current}>
        <svg
          className="rotating-findings__icon"
          viewBox="0 0 16 16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M8 2.2a3.8 3.8 0 0 0-2.3 6.82c.44.34.72.84.78 1.39l.02.26h3l.02-.26c.06-.55.34-1.05.78-1.39A3.8 3.8 0 0 0 8 2.2Z"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M6.6 12.6h2.8M7.1 14.3h1.8"
            stroke="currentColor"
            strokeWidth="1.5"
            strokeLinecap="round"
          />
        </svg>
        <span className="rotating-findings__text">{current}</span>
      </div>

      {items.length > 1 && (
        <div
          className="rotating-findings__dots"
          role="tablist"
          aria-label={ariaLabel}
          onKeyDown={handleTabKeyDown}
        >
          {items.map((item, i) => (
            <button
              key={`${i}-${item.slice(0, 16)}`}
              type="button"
              role="tab"
              aria-selected={i === active}
              aria-label={`Hallazgo ${i + 1} de ${items.length}`}
              className="rotating-findings__dot"
              onClick={(event) => {
                event.stopPropagation()
                setIndex(i)
              }}
            >
              <span className="rotating-findings__bar" />
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
