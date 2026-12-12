import { useEffect, useId, useState, type CSSProperties, type RefObject } from 'react'
import './animated-beam.css'

export interface AnimatedBeamProps {
  /** Contenedor posicionado que envuelve ambos extremos. */
  containerRef: RefObject<HTMLElement | null>
  /** Elemento origen del haz. */
  fromRef: RefObject<HTMLElement | null>
  /** Elemento destino del haz. */
  toRef: RefObject<HTMLElement | null>
  /** Curvatura perpendicular en px (negativo invierte el arco; 0 = línea recta). */
  curvature?: number
  /** Invierte el sentido del pulso (`to` -> `from`). */
  reverse?: boolean
  /** Duración de un recorrido en segundos. */
  duration?: number
  /** Retardo inicial en segundos para escalonar conectores. */
  delay?: number
  /** Color de la guía base. */
  pathColor?: string
  /** Grosor de la guía base. */
  pathWidth?: number
  /** Opacidad de la guía base. */
  pathOpacity?: number
  /** Color del pulso luminoso. */
  beamColor?: string
  /** Longitud del pulso en px. */
  beamLength?: number
  /** Pausa el pulso dejando visible la guía. */
  paused?: boolean
  /** Oculta el conector por debajo de 1024 px. */
  desktopOnly?: boolean
  /** Punto de anclaje en el origen. */
  fromAnchor?: 'center' | 'auto-edge' | 'left' | 'right'
  /** Punto de anclaje en el destino (`circle` se detiene en el perímetro exterior). */
  toAnchor?: 'center' | 'circle'
  /** Margen exterior en px cuando `toAnchor="circle"`. */
  ringPadding?: number
  className?: string
}

interface Geometry {
  width: number
  height: number
  d: string
  length: number
  x1: number
  y1: number
  x2: number
  y2: number
}

function round1(value: number): number {
  return Math.round(value * 10) / 10
}

function centreIn(container: DOMRect, node: DOMRect) {
  return {
    x: node.left - container.left + node.width / 2,
    y: node.top - container.top + node.height / 2,
  }
}

function joinClasses(...parts: Array<string | false | undefined>): string {
  return parts.filter(Boolean).join(' ')
}

/**
 * Conector curvo SVG con pulso de luz sutil entre dos nodos del DOM.
 * Re-mide automáticamente con ResizeObserver y respeta prefers-reduced-motion.
 */
export function AnimatedBeam({
  containerRef,
  fromRef,
  toRef,
  curvature = 60,
  reverse = false,
  duration = 3.4,
  delay = 0,
  pathColor = '#1E6B2E',
  pathWidth = 1.5,
  pathOpacity = 0.14,
  beamColor = '#8DC63F',
  beamLength = 42,
  paused = false,
  desktopOnly = true,
  fromAnchor = 'center',
  toAnchor = 'center',
  ringPadding = 2,
  className,
}: AnimatedBeamProps) {
  const rawId = useId()
  const gradientId = `previa-beam-${rawId.replace(/:/g, '')}`
  const [geometry, setGeometry] = useState<Geometry | null>(null)

  useEffect(() => {
    const container = containerRef.current
    const from = fromRef.current
    const to = toRef.current
    if (!container || !from || !to) return

    const measure = () => {
      const box = container.getBoundingClientRect()
      if (box.width <= 0 || box.height <= 0) {
        setGeometry(null)
        return
      }

      const fromBox = from.getBoundingClientRect()
      const toBox = to.getBoundingClientRect()
      const fromCenter = centreIn(box, fromBox)
      const toCenter = centreIn(box, toBox)

      let start = fromCenter
      if (fromAnchor === 'left') {
        start = { x: fromBox.left - box.left + 2, y: fromCenter.y }
      } else if (fromAnchor === 'right') {
        start = { x: fromBox.right - box.left - 2, y: fromCenter.y }
      } else if (fromAnchor === 'auto-edge') {
        start =
          fromCenter.x <= toCenter.x
            ? { x: fromBox.right - box.left - 2, y: fromCenter.y }
            : { x: fromBox.left - box.left + 2, y: fromCenter.y }
      }

      let end = toCenter
      if (toAnchor === 'circle' && toBox.width > 0 && toBox.height > 0) {
        const radius = Math.min(toBox.width, toBox.height) / 2 + ringPadding
        const vx = start.x - toCenter.x
        const vy = start.y - toCenter.y
        const dist = Math.hypot(vx, vy) || 1
        if (dist > radius + 4) {
          end = {
            x: toCenter.x + (vx / dist) * radius,
            y: toCenter.y + (vy / dist) * radius,
          }
        }
      }

      const dx = end.x - start.x
      const dy = end.y - start.y
      const span = Math.hypot(dx, dy)
      if (span < 4) {
        setGeometry(null)
        return
      }

      const midX = (start.x + end.x) / 2
      const midY = (start.y + end.y) / 2
      const controlX = midX + (-dy / span) * curvature
      const controlY = midY + (dx / span) * curvature

      const sx = round1(start.x)
      const sy = round1(start.y)
      const ex = round1(end.x)
      const ey = round1(end.y)
      const d = `M ${sx},${sy} Q ${round1(controlX)},${round1(controlY)} ${ex},${ey}`
      const legs =
        Math.hypot(controlX - start.x, controlY - start.y) +
        Math.hypot(end.x - controlX, end.y - controlY)

      setGeometry({
        width: round1(box.width),
        height: round1(box.height),
        d,
        length: (span + legs) / 2,
        x1: sx,
        y1: sy,
        x2: ex,
        y2: ey,
      })
    }

    measure()
    const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(measure) : null
    observer?.observe(container)
    observer?.observe(from)
    observer?.observe(to)
    window.addEventListener('resize', measure)

    return () => {
      observer?.disconnect()
      window.removeEventListener('resize', measure)
    }
  }, [containerRef, fromRef, toRef, curvature, fromAnchor, toAnchor, ringPadding])

  if (!geometry) return null

  const total = Math.max(Math.round(geometry.length), 1)
  const effectiveBeamLength = Math.min(beamLength, Math.max(total * 0.65, 18))
  const lap = total + effectiveBeamLength
  const travel = reverse ? lap : -lap

  return (
    <svg
      aria-hidden="true"
      width={geometry.width}
      height={geometry.height}
      viewBox={`0 0 ${geometry.width} ${geometry.height}`}
      fill="none"
      className={joinClasses('animated-beam', desktopOnly && 'animated-beam--desktop-only', className)}
    >
      <defs>
        <linearGradient
          id={gradientId}
          gradientUnits="userSpaceOnUse"
          x1={geometry.x1}
          y1={geometry.y1}
          x2={geometry.x2}
          y2={geometry.y2}
        >
          <stop offset="0%" stopColor={pathColor} stopOpacity="0" />
          <stop offset="18%" stopColor={pathColor} stopOpacity="0.55" />
          <stop offset="50%" stopColor={beamColor} stopOpacity="0.95" />
          <stop offset="82%" stopColor={pathColor} stopOpacity="0.55" />
          <stop offset="100%" stopColor={pathColor} stopOpacity="0" />
        </linearGradient>
      </defs>

      <path
        d={geometry.d}
        stroke={pathColor}
        strokeWidth={pathWidth}
        strokeOpacity={pathOpacity}
        strokeLinecap="round"
      />

      <path
        className="animated-beam__pulse"
        d={geometry.d}
        stroke={`url(#${gradientId})`}
        strokeWidth={pathWidth + 1.1}
        strokeLinecap="round"
        strokeDasharray={`${round1(effectiveBeamLength)} ${total}`}
        strokeDashoffset={0}
        style={
          {
            '--beam-travel': `${round1(travel)}`,
            '--beam-duration': `${duration}s`,
            '--beam-delay': `${delay}s`,
            '--beam-play-state': paused ? 'paused' : 'running',
          } as CSSProperties
        }
      />
    </svg>
  )
}
