import { useEffect, useRef, useState } from 'react'

const INTEGER_FORMATTER = new Intl.NumberFormat('es-CO', {
  maximumFractionDigits: 0,
  useGrouping: 'always',
} as unknown as Intl.NumberFormatOptions)

interface ParsedNumericText {
  prefix: string
  target: number
  decimals: number
  hasGrouping: boolean
  suffix: string
}

/**
 * Extrae prefijo, número (formato es-CO), decimales y sufijo de una cadena KPI.
 * Devuelve null si la cadena no es animable (p. ej. "N/A" o "—").
 */
function parseNumericText(raw: string): ParsedNumericText | null {
  const match = /^([^\d−-]*?)([−-]?\d[\d.,]*)(.*)$/.exec(raw.trim())
  if (!match) return null

  const [, prefix = '', numPart = '', suffix = ''] = match
  const isNegative = numPart.startsWith('−') || numPart.startsWith('-')
  const unsigned = isNegative ? numPart.slice(1) : numPart
  const hasGrouping = /\.\d{3}(?:[.,]|$)/.test(unsigned)
  const normalized = unsigned.replace(/\./g, '').replace(',', '.')
  const magnitude = Number.parseFloat(normalized)
  if (!Number.isFinite(magnitude)) return null

  const target = isNegative ? -magnitude : magnitude
  const decimalMatch = /,(\d+)$/.exec(unsigned)
  const decimals = decimalMatch ? decimalMatch[1]!.length : 0

  return { prefix, target, decimals, hasGrouping, suffix }
}

function formatLikeSource(value: number, parsed: ParsedNumericText): string {
  const sign = value < 0 ? '−' : ''
  const abs = Math.abs(value)
  if (parsed.decimals > 0) {
    const fixed = abs.toFixed(parsed.decimals).replace('.', ',')
    return `${parsed.prefix}${sign}${fixed}${parsed.suffix}`
  }
  const rounded = Math.round(abs)
  const body = parsed.hasGrouping ? INTEGER_FORMATTER.format(rounded) : String(rounded)
  return `${parsed.prefix}${sign}${body}${parsed.suffix}`
}

function prefersInstantValue(): boolean {
  if (typeof window === 'undefined') return true
  if (typeof navigator !== 'undefined' && /jsdom/i.test(navigator.userAgent)) return true
  if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return true
  }
  return typeof window.requestAnimationFrame !== 'function'
}

/**
 * Anima suavemente cifras numéricas al montarse o cambiar en navegador real.
 * En `prefers-reduced-motion: reduce` y entornos de test (`jsdom`), entrega el valor final al instante.
 */
export function useCountUpText(value: string, durationMs = 520): string {
  const [display, setDisplay] = useState(() => {
    if (prefersInstantValue() || durationMs <= 0) return value
    const parsed = parseNumericText(value)
    return parsed ? formatLikeSource(0, parsed) : value
  })
  const previousNumberRef = useRef<number | null>(null)

  useEffect(() => {
    const parsed = parseNumericText(value)
    if (!parsed || prefersInstantValue() || durationMs <= 0) {
      setDisplay(value)
      previousNumberRef.current = parsed?.target ?? null
      return
    }

    const from = previousNumberRef.current ?? 0
    const to = parsed.target
    if (from === to) {
      setDisplay(value)
      return
    }

    let frame = 0
    let startTime: number | null = null

    const step = (timestamp: number) => {
      if (startTime === null) startTime = timestamp
      const elapsed = timestamp - startTime
      const progress = Math.min(elapsed / durationMs, 1)
      const eased = 1 - Math.pow(1 - progress, 4)
      const current = from + (to - from) * eased

      if (progress < 1) {
        setDisplay(formatLikeSource(current, parsed))
        frame = window.requestAnimationFrame(step)
      } else {
        previousNumberRef.current = to
        setDisplay(value)
      }
    }

    frame = window.requestAnimationFrame(step)
    return () => {
      window.cancelAnimationFrame(frame)
    }
  }, [value, durationMs])

  return display
}
