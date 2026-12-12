import { forwardRef, type CSSProperties, type ReactNode } from 'react'
import { useCountUpText } from './useCountUp'
import './kpi-bento.css'

export type KpiTone = 'default' | 'critical' | 'ok' | 'alert' | 'gold'

export interface StatProps {
  label: string
  side: 'left' | 'right'
  tone?: KpiTone
  prefix?: string
  value: string
  suffix?: string
  detail: string
  badge?: string
  icon?: ReactNode
  hasPersistentHover?: boolean
  revealOrder?: number
  className?: string
}

export type KpiBentoCardProps = StatProps

function DefaultKpiIcon({ tone, label }: { tone: KpiTone; label: string }) {
  const normalized = label.toLowerCase()

  if (tone === 'critical') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 4L3.5 19h17L12 4z" />
        <path d="M12 10v4" />
        <path d="M12 17h.01" />
      </svg>
    )
  }

  if (tone === 'ok') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M8.5 12.5l2.5 2.5 4.5-5" />
      </svg>
    )
  }

  if (tone === 'alert') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" />
        <path d="M12 7.5V12l3 1.8" />
      </svg>
    )
  }

  if (tone === 'gold') {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M13 3L5.5 13.5H12l-1 7.5 7.5-10.5H12L13 3z" />
      </svg>
    )
  }

  if (normalized.includes('compra') || normalized.includes('orden') || normalized.includes('oc')) {
    return (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M4.5 8.5L12 4l7.5 4.5v7L12 20l-7.5-4.5v-7z" />
        <path d="M4.5 8.5L12 13l7.5-4.5" />
        <path d="M12 13v7" />
      </svg>
    )
  }

  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 18h16" />
      <path d="M6.5 15V10" />
      <path d="M12 15V6" />
      <path d="M17.5 15v-3" />
    </svg>
  )
}

function joinClasses(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/** Tarjeta KPI Bento de PrevIA con soporte de ref para conectores AnimatedBeam. */
export const KpiBentoCard = forwardRef<HTMLElement, StatProps>(function KpiBentoCard(
  {
    label,
    side,
    tone = 'default',
    prefix,
    value,
    suffix,
    detail,
    badge,
    icon,
    hasPersistentHover = false,
    revealOrder,
    className,
  },
  ref,
) {
  const animatedValue = useCountUpText(value)
  const style =
    revealOrder !== undefined
      ? ({ '--reveal-delay': `${revealOrder * 40}ms` } as CSSProperties)
      : undefined

  return (
    <article
      ref={ref}
      style={style}
      className={joinClasses(
        'card stat',
        `stat--${side}`,
        'kpi-bento',
        `kpi-bento--${side}`,
        `kpi-bento--${tone}`,
        hasPersistentHover && 'kpi-bento--persistent',
        revealOrder !== undefined && 'dash-reveal',
        className,
      )}
    >
      <div className="kpi-bento__dots" aria-hidden="true" />
      <div className="kpi-bento__body">
        <header className="stat__head kpi-bento__head">
          <span className={`kpi-bento__icon kpi-bento__icon--${tone}`} aria-hidden="true">
            {icon ?? <DefaultKpiIcon tone={tone} label={label} />}
          </span>
          <span className="eyebrow kpi-bento__label">{label}</span>
          {badge && (
            <span className="tag tag--gold kpi-bento__badge" title={badge}>
              {badge}
            </span>
          )}
        </header>

        <p className="stat__figure">
          {prefix && <span className="stat__unit">{prefix}</span>}
          <strong className={`stat__value stat__value--${tone}`}>{animatedValue}</strong>
          {suffix && <span className="stat__unit">{suffix}</span>}
        </p>

        <p className="stat__detail">{detail}</p>
      </div>
    </article>
  )
})
