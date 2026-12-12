import { useEffect, useRef } from 'react'
import './DotWave.css'

// Fondo decorativo del login: una onda de puntos que se expande desde el centro.
// Adaptado de «Dot Wave» (canvas 2D nativo, sin dependencias).

interface DotWaveProps {
  dotGap?: number
  dotRadiusMax?: number
  expansionSpeed?: number
  repeatAnimation?: boolean
  lightIntensity?: number
  fadeIntensity?: number
  className?: string
}

const WAVE_FRONT_WIDTH = 80
const FADE_OUT_DISTANCE = 150
const FRAME_INTERVAL_MS = 1000 / 30
const MAX_DPR = 2

interface Dot {
  x: number
  y: number
  distance: number
}

export function DotWave({
  dotGap = 26,
  dotRadiusMax = 2,
  expansionSpeed = 140,
  repeatAnimation = true,
  lightIntensity = 0.3,
  fadeIntensity = 0.12,
  className,
}: DotWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const container = containerRef.current
    if (!canvas || !container) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const styles = getComputedStyle(container)
    const dotColor = styles.getPropertyValue('--brand').trim() || styles.color
    const glowColor = styles.getPropertyValue('--lima').trim() || dotColor

    const motionQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    let reduced = motionQuery?.matches ?? false

    let width = 0
    let height = 0
    let maxRadius = 0
    let dots: Dot[] = []
    let rafId = 0
    let lastFrame = 0
    let waveStart = 0
    let elapsedBase = 0 // tiempo acumulado de la onda (ms), no se reinicia al redimensionar

    function layout() {
      const rect = container!.getBoundingClientRect()
      width = Math.max(1, Math.round(rect.width))
      height = Math.max(1, Math.round(rect.height))
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR)
      canvas!.width = Math.round(width * dpr)
      canvas!.height = Math.round(height * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)

      const cx = width / 2
      const cy = height / 2
      maxRadius = Math.hypot(width, height) / 2
      const cols = Math.floor(width / dotGap) + 2
      const rows = Math.floor(height / dotGap) + 1
      const startX = Math.round((width - (cols - 1) * dotGap) / 2)
      const startY = Math.round((height - (rows - 1) * dotGap) / 2)

      dots = []
      for (let j = 0; j < rows; j++) {
        const offset = j % 2 === 0 ? -dotGap / 2 : 0
        for (let i = 0; i < cols; i++) {
          const x = startX + offset + i * dotGap
          const y = startY + j * dotGap
          const distance = Math.hypot(x - cx, y - cy)
          if (distance <= maxRadius) dots.push({ x, y, distance })
        }
      }
    }

    function draw(expansionRadius: number) {
      ctx!.clearRect(0, 0, width, height)
      for (const dot of dots) {
        if (dot.distance > expansionRadius) continue
        const behind = expansionRadius - dot.distance
        let alpha: number
        let front = 0
        if (behind < WAVE_FRONT_WIDTH) {
          front = 1 - behind / WAVE_FRONT_WIDTH
          alpha = Math.min(lightIntensity + front * 0.2, 1)
        } else if (behind < FADE_OUT_DISTANCE) {
          alpha = lightIntensity * (1 - (behind / FADE_OUT_DISTANCE) * (1 - fadeIntensity))
        } else {
          alpha = lightIntensity * fadeIntensity
        }
        ctx!.globalAlpha = alpha
        if (front > 0) {
          ctx!.shadowBlur = 12 * front
          ctx!.shadowColor = glowColor
        } else {
          ctx!.shadowBlur = 0
        }
        ctx!.fillStyle = dotColor
        ctx!.beginPath()
        ctx!.arc(dot.x, dot.y, dotRadiusMax, 0, Math.PI * 2)
        ctx!.fill()
      }
      ctx!.globalAlpha = 1
      ctx!.shadowBlur = 0
    }

    function drawStatic() {
      draw(maxRadius + FADE_OUT_DISTANCE)
    }

    function tick(now: number) {
      rafId = requestAnimationFrame(tick)
      if (now - lastFrame < FRAME_INTERVAL_MS) return
      lastFrame = now
      let elapsed = elapsedBase + (now - waveStart)
      let radius = (elapsed / 1000) * expansionSpeed
      if (repeatAnimation && radius > maxRadius + 100) {
        waveStart = now
        elapsedBase = 0
        elapsed = 0
        radius = 0
      }
      draw(radius)
    }

    function start() {
      cancelAnimationFrame(rafId)
      if (reduced) {
        drawStatic()
        return
      }
      waveStart = performance.now()
      rafId = requestAnimationFrame(tick)
    }

    function onVisibility() {
      if (reduced) return
      if (document.hidden) {
        cancelAnimationFrame(rafId)
        elapsedBase += performance.now() - waveStart
      } else {
        waveStart = performance.now()
        cancelAnimationFrame(rafId)
        rafId = requestAnimationFrame(tick)
      }
    }

    function onMotionChange(event: MediaQueryListEvent) {
      reduced = event.matches
      start()
    }

    layout()
    start()

    const observer = new ResizeObserver(() => {
      layout()
      if (reduced) drawStatic()
    })
    observer.observe(container)
    document.addEventListener('visibilitychange', onVisibility)
    motionQuery?.addEventListener('change', onMotionChange)

    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
      document.removeEventListener('visibilitychange', onVisibility)
      motionQuery?.removeEventListener('change', onMotionChange)
    }
  }, [dotGap, dotRadiusMax, expansionSpeed, repeatAnimation, lightIntensity, fadeIntensity])

  return (
    <div ref={containerRef} className={`dotwave${className ? ` ${className}` : ''}`} aria-hidden="true">
      <canvas ref={canvasRef} className="dotwave__canvas" />
    </div>
  )
}

export default DotWave
