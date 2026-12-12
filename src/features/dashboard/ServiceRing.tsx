import { forwardRef, type KeyboardEvent, useMemo, useState } from 'react'
import { formatInteger, formatPercent, pluralize } from '../../shared/formatters'
import { MagicRings } from './MagicRings'
import { RotatingFindings } from './RotatingFindings'
import { useCountUpText } from './useCountUp'
import type { RiskRow, ServiceClass } from './types'
import './service-ring.css'

export interface ServiceRingProps {
  /** Fracción de la API (0.91). null → N/A. */
  service: number | null
  classes: RiskRow[]
  /** Hallazgos breves que rotan dentro de la tarjeta central cuando no hay segmento activo. */
  findings?: string[]
  /** Nivel de servicio por clase opcional para mostrar al inspeccionar un segmento. */
  serviceByClass?: Partial<Record<ServiceClass, number | null>>
}

const SIZE = 440
const CENTER = SIZE / 2
const OUTER_R = 190
const OUTER_W = 12
const INNER_R = 150
const INNER_W = 18
const TICKS = 48

const CLASS_COLOR: Record<string, string> = {
  B: 'var(--critico)',
  A: 'var(--alerta)',
  C: 'var(--verde-vivo)',
}

const TICK_LINES = Array.from({ length: TICKS }, (_, i) => {
  const angle = (i / TICKS) * 2 * Math.PI
  const cardinal = i % (TICKS / 4) === 0
  const r1 = OUTER_R + 14
  const r2 = OUTER_R + (cardinal ? 28 : 21)
  return {
    index: i,
    cardinal,
    x1: CENTER + r1 * Math.cos(angle),
    y1: CENTER + r1 * Math.sin(angle),
    x2: CENTER + r2 * Math.cos(angle),
    y2: CENTER + r2 * Math.sin(angle),
  }
})

function buildDefaultFindings(classes: RiskRow[]): string[] {
  const items: string[] = []
  for (const row of classes) {
    if (row.total <= 0) continue
    if (row.critical > 0) {
      items.push(
        `Clase ${row.materialClass}: ${formatInteger(row.critical)} ${pluralize(row.critical, 'material crítico', 'materiales críticos')}`,
      )
    } else if (row.high > 0) {
      items.push(
        `Clase ${row.materialClass}: ${formatInteger(row.high)} en riesgo alto`,
      )
    }
  }
  return items
}

/** Anillo exterior = nivel de servicio. Anillo interior = reparto de materiales por clase. */
export const ServiceRing = forwardRef<HTMLDivElement, ServiceRingProps>(function ServiceRing(
  { service, classes, findings, serviceByClass },
  ref,
) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const [pinnedIndex, setPinnedIndex] = useState<number | null>(null)
  const activeIndex = hoveredIndex ?? pinnedIndex

  const outerLength = 2 * Math.PI * OUTER_R
  const innerLength = 2 * Math.PI * INNER_R
  const total = classes.reduce((sum, row) => sum + row.total, 0)
  const gap = INNER_W + 6

  // El primer segmento queda centrado arriba, como en el diseño.
  const firstShare = total > 0 && classes[0] ? classes[0].total / total : 0
  const startAngle = -90 - firstShare * 180

  let consumed = 0
  const segments = classes.map((row) => {
    const share = total > 0 ? row.total / total : 0
    const length = Math.max(share * innerLength - gap, 0)
    const offset = consumed + gap / 2
    consumed += share * innerLength
    return {
      key: row.materialClass,
      color: CLASS_COLOR[row.materialClass] ?? 'var(--secundario)',
      length,
      offset,
      total: row.total,
      critical: row.critical,
      high: row.high,
      share,
      shareText: formatPercent(share),
    }
  })

  const interactiveSegments = segments.filter((segment) => segment.length > 0)
  const safeActiveIndex =
    activeIndex !== null && activeIndex >= 0 && activeIndex < interactiveSegments.length ? activeIndex : null
  const activeSegment = safeActiveIndex !== null ? interactiveSegments[safeActiveIndex]! : null

  const resolvedFindings = useMemo(
    () => (findings !== undefined ? findings : buildDefaultFindings(classes)),
    [findings, classes],
  )

  const summaryText = formatPercent(service)
  const animatedSummary = useCountUpText(summaryText, 620)
  const summaryLabel = `Nivel de servicio ${summaryText}`

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const count = interactiveSegments.length
    if (count === 0) return

    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault()
      setHoveredIndex(null)
      setPinnedIndex((prev) => (prev === null ? 0 : (prev + 1) % count))
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault()
      setHoveredIndex(null)
      setPinnedIndex((prev) => (prev === null ? count - 1 : (prev - 1 + count) % count))
    } else if (event.key === 'Home') {
      event.preventDefault()
      setHoveredIndex(null)
      setPinnedIndex(0)
    } else if (event.key === 'End') {
      event.preventDefault()
      setHoveredIndex(null)
      setPinnedIndex(count - 1)
    } else if (event.key === 'Escape' && safeActiveIndex !== null) {
      event.preventDefault()
      setHoveredIndex(null)
      setPinnedIndex(null)
    }
  }

  const activeSubdetail = activeSegment
    ? serviceByClass?.[activeSegment.key] !== undefined
      ? `Servicio ${formatPercent(serviceByClass[activeSegment.key])}`
      : activeSegment.critical > 0
        ? `${formatInteger(activeSegment.critical)} ${pluralize(activeSegment.critical, 'crítico', 'críticos')}`
        : activeSegment.high > 0
          ? `${formatInteger(activeSegment.high)} en riesgo alto`
          : 'Sin riesgo crítico'
    : null

  const liveAnnouncement = activeSegment
    ? `Clase ${activeSegment.key}: ${formatInteger(activeSegment.total)} ${pluralize(activeSegment.total, 'material', 'materiales')}, ${activeSegment.shareText} del total, ${activeSubdetail}.`
    : ''

  return (
    <div ref={ref} className="service-ring">
      <MagicRings
        className="service-ring__magic"
        color="#1E6B2E"
        colorTwo="#8DC63F"
        colorThree="#E0A800"
        theme="light"
        motion="pulse"
        ringCount={4}
        speed={0.5}
        opacity={0.26}
        glow={0.55}
        lineThickness={1.35}
        baseRadius={0.31}
        radiusStep={0.036}
        expansion={0.03}
        followMouse={false}
        clickBurst={false}
        hoverIntensity={0}
        hoverScale={1}
      />

      <div
        className="service-ring__wheel"
        role="group"
        tabIndex={interactiveSegments.length > 0 ? 0 : undefined}
        aria-label={`${summaryLabel}. Usa las flechas para inspeccionar cada clase.`}
        onKeyDown={handleKeyDown}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
            setHoveredIndex(null)
            setPinnedIndex(null)
          }
        }}
      >
        <svg
          viewBox={`0 0 ${SIZE} ${SIZE}`}
          role="img"
          aria-label={summaryLabel}
          onPointerLeave={(event) => {
            if (event.pointerType !== 'touch') setHoveredIndex(null)
          }}
        >
          {TICK_LINES.map((tick) => (
            <line
              key={tick.index}
              x1={tick.x1}
              y1={tick.y1}
              x2={tick.x2}
              y2={tick.y2}
              stroke={tick.cardinal ? 'var(--oro)' : 'var(--borde)'}
              strokeWidth={tick.cardinal ? 2 : 1.5}
              strokeLinecap="round"
            />
          ))}

          <circle cx={CENTER} cy={CENTER} r={OUTER_R} fill="none" stroke="var(--borde)" strokeWidth={OUTER_W} />
          {service != null && (
            <circle
              className="service-ring__outer-arc"
              data-dimmed={activeSegment ? 'true' : undefined}
              cx={CENTER}
              cy={CENTER}
              r={OUTER_R}
              fill="none"
              stroke="var(--oro)"
              strokeWidth={OUTER_W}
              strokeLinecap="round"
              strokeDasharray={`${Math.max(Math.min(service, 1), 0) * outerLength} ${outerLength}`}
              transform={`rotate(-90 ${CENTER} ${CENTER})`}
            />
          )}

          <g transform={`rotate(${startAngle} ${CENTER} ${CENTER})`}>
            {interactiveSegments.map((segment, index) => {
              const isActive = safeActiveIndex === index
              const isDimmed = safeActiveIndex !== null && !isActive
              return (
                <g
                  key={segment.key}
                  className="service-ring__segment"
                  data-active={isActive ? 'true' : undefined}
                  data-dimmed={isDimmed ? 'true' : undefined}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== 'touch') setHoveredIndex(index)
                  }}
                  onPointerLeave={(event) => {
                    if (event.pointerType !== 'touch') {
                      setHoveredIndex((prev) => (prev === index ? null : prev))
                    }
                  }}
                  onClick={() => {
                    if (pinnedIndex === index) {
                      setPinnedIndex(null)
                      setHoveredIndex(null)
                    } else {
                      setPinnedIndex(index)
                    }
                  }}
                >
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={INNER_R}
                    fill="none"
                    stroke="transparent"
                    strokeWidth={INNER_W + 14}
                    strokeLinecap="round"
                    strokeDasharray={`${segment.length} ${innerLength}`}
                    strokeDashoffset={-segment.offset - INNER_W / 2}
                    pointerEvents="stroke"
                  />
                  <circle
                    cx={CENTER}
                    cy={CENTER}
                    r={INNER_R}
                    fill="none"
                    stroke={segment.color}
                    strokeWidth={INNER_W}
                    strokeLinecap="round"
                    strokeDasharray={`${segment.length} ${innerLength}`}
                    strokeDashoffset={-segment.offset - INNER_W / 2}
                  />
                </g>
              )
            })}
          </g>

          <circle
            cx={CENTER}
            cy={CENTER}
            r={INNER_R - INNER_W - 8}
            fill="var(--superficie)"
            stroke="var(--borde)"
            onPointerEnter={(event) => {
              if (event.pointerType !== 'touch') setHoveredIndex(null)
            }}
            onClick={() => {
              setPinnedIndex(null)
              setHoveredIndex(null)
            }}
          />
        </svg>

        <div className="service-ring__center">
          {activeSegment ? (
            <div key={`segment-${activeSegment.key}`} className="service-ring__readout">
              <span className="service-ring__label">
                <span
                  className="service-ring__swatch"
                  style={{ background: activeSegment.color }}
                  aria-hidden="true"
                />
                Clase {activeSegment.key}
              </span>
              <strong className="service-ring__value">{formatInteger(activeSegment.total)}</strong>
              <span className="service-ring__caption">{activeSegment.shareText} del total</span>
              {activeSubdetail && <span className="service-ring__subdetail">{activeSubdetail}</span>}
            </div>
          ) : (
            <div key="summary" className="service-ring__readout">
              <span className="service-ring__label">Nivel de servicio</span>
              <strong className="service-ring__value">{animatedSummary}</strong>
              <span className="service-ring__caption">promedio por material</span>
              {resolvedFindings.length > 0 && <RotatingFindings findings={resolvedFindings} />}
            </div>
          )}
        </div>

        <span className="sr-only" aria-live="polite">
          {liveAnnouncement}
        </span>
      </div>
    </div>
  )
})

ServiceRing.displayName = 'ServiceRing'
