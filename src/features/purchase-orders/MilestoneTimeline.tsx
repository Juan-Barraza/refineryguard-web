import type { CSSProperties, ReactNode } from 'react'
import { CheckIcon } from '../../shared/components/icons'
import { formatCivilDate } from '../../shared/formatters'
import type { Milestone } from './types'
import './milestone-timeline.css'

const DARK_CONTENT = '#10231A'
const LIGHT_CONTENT = '#FFFFFF'

const STEP_COLORS = {
  done: '#1E6B2E',
  current: '#E0A800',
  overdue: '#C63228',
  pending: '#FFFFFF',
} as const

type VisualKind = keyof typeof STEP_COLORS
type LinkKind = 'done' | 'active' | 'overdue' | 'pending'

function channel(value: number): number {
  const v = value / 255
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
}

function luminance([r, g, b]: [number, number, number]): number {
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function parseColor(input: string): [number, number, number] | null {
  const value = input.trim().toLowerCase()
  const hex = /^#([0-9a-f]{3,8})$/.exec(value)
  if (hex) {
    let h = hex[1]
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('')
    if (h.length !== 6 && h.length !== 8) return null
    return [
      parseInt(h.slice(0, 2), 16),
      parseInt(h.slice(2, 4), 16),
      parseInt(h.slice(4, 6), 16),
    ]
  }
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(value)
  if (rgb) return [Number(rgb[1]), Number(rgb[2]), Number(rgb[3])]
  return null
}

const DARK_CONTENT_LUMINANCE = luminance(parseColor(DARK_CONTENT)!)

/** "light" = glifo blanco, "dark" = glifo oscuro con mayor contraste WCAG; null = color dinámico. */
function readableOn(fill: string): 'light' | 'dark' | null {
  const rgb = parseColor(fill)
  if (!rgb) return null
  const y = luminance(rgb)
  const white = 1.05 / (y + 0.05)
  const dark = (y + 0.05) / (DARK_CONTENT_LUMINANCE + 0.05)
  return white >= dark ? 'light' : 'dark'
}

function readableOnCss(fill: string): string {
  return `oklch(from ${fill} clamp(0.25, (0.6 - l) * 1000, 1) 0 0)`
}

function dotStyle(color: string): CSSProperties {
  const tone = readableOn(color)
  if (tone === null) {
    return { backgroundColor: color, color: readableOnCss(color) }
  }
  return {
    backgroundColor: color,
    color: tone === 'dark' ? DARK_CONTENT : LIGHT_CONTENT,
  }
}

function OverdueIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 7v6" />
      <circle cx="12" cy="17" r="1" fill="currentColor" stroke="none" />
    </svg>
  )
}

function CurrentIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="7.5" />
      <path d="M12 8.5V12l2.5 1.5" />
    </svg>
  )
}

function dateText(milestone: Milestone): string {
  const date = formatCivilDate(milestone.date)
  switch (milestone.dateKind) {
    case 'DUE':
      return milestone.state === 'OVERDUE' ? `Vencido ${date}` : `Vence ${date}`
    case 'ESTIMATED':
      return `Est. ${date}`
    case 'ETA':
      return `ETA ${date}`
    default:
      return date
  }
}

const STATE_TEXT: Record<Milestone['state'], string> = {
  DONE: 'Hecho',
  OVERDUE: 'Vencido',
  PENDING: 'Pendiente',
  SKIPPED: 'No aplica',
}

const VISUAL_STATUS_LABEL: Record<VisualKind, string> = {
  done: 'Completado',
  current: 'En curso',
  overdue: 'Atrasado',
  pending: 'Programado',
}

function stepVisualKind(milestone: Milestone, index: number, currentIndex: number): VisualKind {
  if (milestone.state === 'DONE') return 'done'
  if (milestone.state === 'OVERDUE') return 'overdue'
  if (index === currentIndex) return 'current'
  return 'pending'
}

/** Tramo hacia el siguiente hito: verde si ambos están hechos, verde-lima al hito actual, punteado rojo si venció. */
function linkTo(
  current: Milestone,
  next: Milestone | undefined,
  nextIndex: number,
  currentIndex: number,
): LinkKind {
  if (!next || current.state !== 'DONE') return 'pending'
  if (next.state === 'DONE') return 'done'
  if (next.state === 'OVERDUE') return 'overdue'
  if (nextIndex === currentIndex) return 'active'
  return 'pending'
}

function dotGlyph(kind: VisualKind): ReactNode {
  switch (kind) {
    case 'done':
      return <CheckIcon size={14} />
    case 'overdue':
      return <OverdueIcon />
    case 'current':
      return <CurrentIcon />
    default:
      return <span className="po-tl__inner-dot" />
  }
}

/** Lista ordenada de hitos: icono + texto de estado, no solo color. Solo dibuja los hitos que llegan. */
export function MilestoneTimeline({ milestones }: { milestones: Milestone[] }) {
  const steps = milestones.filter((m) => m.state !== 'SKIPPED')
  const hasOverdue = steps.some((m) => m.state === 'OVERDUE')
  const currentIndex = hasOverdue ? -1 : steps.findIndex((m) => m.state === 'PENDING')

  return (
    <ol
      className="po-tl"
      data-slot="timeline"
      aria-label="Hitos de la orden"
      style={{ ['--steps' as string]: Math.max(steps.length, 1) }}
    >
      {steps.map((milestone, index) => {
        const kind = stepVisualKind(milestone, index, currentIndex)
        const next = steps[index + 1]
        const link = linkTo(milestone, next, index + 1, currentIndex)
        const fill = STEP_COLORS[kind]

        return (
          <li
            key={milestone.key}
            className={`po-tl__item po-tl__item--${kind}`}
            aria-current={kind === 'current' || kind === 'overdue' ? 'step' : undefined}
            data-link={link}
          >
            <span className="po-tl__time">
              <span className="sr-only">{STATE_TEXT[milestone.state]}: </span>
              {dateText(milestone)}
            </span>

            <div className="po-tl__rail" aria-hidden="true">
              <span
                className="po-tl__dot"
                data-slot="timeline-dot"
                style={dotStyle(fill)}
              >
                {dotGlyph(kind)}
              </span>
              {next && <span className={`po-tl__line po-tl__line--${link}`} />}
            </div>

            <div className="po-tl__body">
              <span className="po-tl__title">{milestone.label}</span>
              <span className="po-tl__status" aria-hidden="true">
                {VISUAL_STATUS_LABEL[kind]}
              </span>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
