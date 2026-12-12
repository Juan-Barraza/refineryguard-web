import type { RefObject } from 'react'
import { AnimatedBeam } from './AnimatedBeam'
import './animated-beam.css'

export interface DashboardStageBeamsProps {
  /** Ref del contenedor `.dash__stage`. */
  containerRef: RefObject<HTMLElement | null>
  /** Ref del contenedor o wrapper de `ServiceRing`. */
  ringRef: RefObject<HTMLElement | null>
  /** 6 refs de tarjetas KPI en orden: [izq-0, izq-1, izq-2, der-0, der-1, der-2]. */
  cardRefs: readonly RefObject<HTMLElement | null>[]
  /** Pausa el pulso luminoso manteniendo las guías estáticas. */
  paused?: boolean
  className?: string
}

const BEAM_PRESETS = [
  { curvature: -26, delay: 0 },
  { curvature: 0, delay: 0.55 },
  { curvature: 26, delay: 1.1 },
  { curvature: 26, delay: 0.25 },
  { curvature: 0, delay: 0.8 },
  { curvature: -26, delay: 1.35 },
] as const

/** Renderiza los 6 conectores curvos simétricos entre tarjetas KPI y ServiceRing en escritorio. */
export function DashboardStageBeams({
  containerRef,
  ringRef,
  cardRefs,
  paused = false,
  className,
}: DashboardStageBeamsProps) {
  return (
    <div
      className={className ? `dash-stage-beams ${className}` : 'dash-stage-beams'}
      aria-hidden="true"
    >
      {BEAM_PRESETS.map((preset, index) => {
        const cardRef = cardRefs[index]
        if (!cardRef) return null

        return (
          <AnimatedBeam
            key={index}
            containerRef={containerRef}
            fromRef={cardRef}
            toRef={ringRef}
            fromAnchor="auto-edge"
            toAnchor="circle"
            ringPadding={2}
            curvature={preset.curvature}
            duration={3.4}
            delay={preset.delay}
            pathColor="#1E6B2E"
            pathOpacity={0.14}
            pathWidth={1.5}
            beamColor="#8DC63F"
            beamLength={38}
            paused={paused}
            desktopOnly={false}
          />
        )
      })}
    </div>
  )
}
