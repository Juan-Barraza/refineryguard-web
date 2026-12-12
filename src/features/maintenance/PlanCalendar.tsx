import { useId } from 'react'
import { ChevronLeftIcon, ChevronRightIcon } from '../../shared/components/icons'
import { formatCivilDate, formatCivilDateFull } from '../../shared/formatters'
import { WEEKDAYS_SHORT, monthGrid, monthLabel, weekDays, weekLabel, type GridCell } from './calendar'
import { CalendarEmpty } from './CalendarEmpty'
import { eventsByDay, type CalendarEvent } from './events'
import type { CalendarView, PlanSummary } from './types'

const WEEKDAYS_FULL = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo']
const MONTH_MAX = 2
const WEEK_MAX = 8

const VIEWS: ReadonlyArray<{ id: CalendarView; label: string }> = [
  { id: 'month', label: 'Mes' },
  { id: 'week', label: 'Semana' },
  { id: 'list', label: 'Lista' },
]

interface Props {
  view: CalendarView
  anchor: string
  today: string
  plans: PlanSummary[]
  selectedId: string | null
  loading: boolean
  onSelect: (planId: string) => void
  onMore: (day: string) => void
  onShift: (delta: -1 | 1) => void
  onView: (view: CalendarView) => void
  /** Vuelve al periodo actual (se ofrece solo cuando el calendario está en otro mes o semana). */
  onToday?: () => void
  /** La Lista la dibuja la página; el calendario solo pone la barra. */
  children?: React.ReactNode
}

function EventButton({ event, selected, onSelect }: { event: CalendarEvent; selected: boolean; onSelect: (planId: string) => void }) {
  return (
    <button
      type="button"
      className={`cal-event cal-event--${event.tone}${event.cancelled ? ' is-cancelled' : ''}${selected ? ' is-selected' : ''}`}
      aria-pressed={selected}
      title={`${event.label} · ${formatCivilDate(event.date)}`}
      onClick={() => onSelect(event.planId)}
    >
      <span>{event.label}</span>
    </button>
  )
}

function Cell({ cell, today, events, max, selectedId, onSelect, onMore }: {
  cell: GridCell; today: string; events: CalendarEvent[]; max: number; selectedId: string | null
  onSelect: (planId: string) => void; onMore: (day: string) => void
}) {
  if (!cell.inMonth) return <td className="cal-cell cal-cell--pad" aria-hidden="true" />
  const isToday = cell.iso === today
  const shown = events.slice(0, max)
  const hidden = events.length - shown.length
  return (
    <td className={`cal-cell${isToday ? ' is-today' : ''}`}>
      <time dateTime={cell.iso} className="cal-cell__day" aria-current={isToday ? 'date' : undefined}>
        <span aria-hidden="true">{Number(cell.iso.slice(8))}</span>
        <span className="sr-only">{formatCivilDateFull(cell.iso)}{isToday ? ', hoy' : ''}</span>
      </time>
      {shown.length > 0 && (
        <ul className="cal-cell__events">
          {shown.map((event) => (
            <li key={event.key}><EventButton event={event} selected={event.planId === selectedId} onSelect={onSelect} /></li>
          ))}
          {hidden > 0 && (
            <li>
              <button type="button" className="cal-more" onClick={() => onMore(cell.iso)} aria-label={`Ver los ${events.length} eventos del ${formatCivilDate(cell.iso)} en la lista`}>
                +{hidden} más
              </button>
            </li>
          )}
        </ul>
      )}
    </td>
  )
}

/** Agenda del mes para pantallas angostas: solo los días con eventos, en orden. */
function Agenda({ days, byDay, selectedId, onSelect }: { days: GridCell[]; byDay: Map<string, CalendarEvent[]>; selectedId: string | null; onSelect: (planId: string) => void }) {
  const withEvents = days.filter((cell) => cell.inMonth && (byDay.get(cell.iso)?.length ?? 0) > 0)
  if (withEvents.length === 0) return null
  return (
    <ol className="cal-agenda" aria-label="Agenda">
      {withEvents.map((cell) => (
        <li key={cell.iso} className="cal-agenda__day">
          <p className="cal-agenda__date">{WEEKDAYS_FULL[(WEEKDAYS_SHORT.length + new Date(`${cell.iso}T00:00:00Z`).getUTCDay() - 1) % 7]} {formatCivilDate(cell.iso)}</p>
          <ul>
            {byDay.get(cell.iso)!.map((event) => (
              <li key={event.key}><EventButton event={event} selected={event.planId === selectedId} onSelect={onSelect} /></li>
            ))}
          </ul>
        </li>
      ))}
    </ol>
  )
}

/** Barra del calendario (mes, selector, leyenda) y la rejilla de Mes o Semana. En Lista, solo la barra y lo que la página pone debajo. */
export function PlanCalendar({ view, anchor, today, plans, selectedId, loading, onSelect, onMore, onShift, onView, onToday, children }: Props) {
  const labelId = useId()
  const label = view === 'week' ? weekLabel(anchor) : monthLabel(anchor)
  const byDay = eventsByDay(plans)
  const weeks = view === 'week' ? [weekDays(anchor)] : monthGrid(anchor)
  const days = weeks.flat()
  const hasEvents = days.some((cell) => cell.inMonth && (byDay.get(cell.iso)?.length ?? 0) > 0)
  const unit = view === 'week' ? 'semana' : 'mes'
  const awayFromToday = view === 'week' ? !weekDays(anchor).some((cell) => cell.iso === today) : anchor.slice(0, 7) !== today.slice(0, 7)

  return (
    <section className="card cal-card" aria-labelledby={labelId}>
      <div className="cal-bar">
        <div className="cal-bar__nav">
          <button type="button" className="cal-nav" onClick={() => onShift(-1)} aria-label={`${view === 'week' ? 'Semana' : 'Mes'} anterior`}><ChevronLeftIcon size={18} /></button>
          <h2 id={labelId} className="cal-bar__label" aria-live="polite">{label}</h2>
          <button type="button" className="cal-nav" onClick={() => onShift(1)} aria-label={`${view === 'week' ? 'Semana' : 'Mes'} siguiente`}><ChevronRightIcon size={18} /></button>
        </div>
        <div className="cal-switch" role="group" aria-label="Vista del calendario">
          {VIEWS.map((item) => (
            <button key={item.id} type="button" aria-pressed={view === item.id} onClick={() => onView(item.id)}>{item.label}</button>
          ))}
        </div>
        <ul className="cal-legend" aria-label="Leyenda">
          <li><span className="cal-dot cal-dot--ok" aria-hidden="true" />Requerida</li>
          <li><span className="cal-dot cal-dot--gold" aria-hidden="true" />Límite de compra</li>
          <li><span className="cal-dot cal-dot--risk" aria-hidden="true" />En riesgo</li>
          <li><span className="cal-dot cal-dot--transit" aria-hidden="true" />Cubierto con tránsito</li>
        </ul>
      </div>

      {view === 'list' ? children : (
        <div className="cal-body" aria-busy={loading}>
          <table className={`cal-grid cal-grid--${view}`} aria-label={`Calendario de planes, ${label}`}>
            <thead>
              <tr>
                {WEEKDAYS_SHORT.map((day, index) => (
                  <th key={day} scope="col"><abbr title={WEEKDAYS_FULL[index]}>{day}</abbr></th>
                ))}
              </tr>
            </thead>
            <tbody>
              {weeks.map((week) => (
                <tr key={week[0]!.iso}>
                  {week.map((cell) => (
                    <Cell key={cell.iso} cell={cell} today={today} events={byDay.get(cell.iso) ?? []} max={view === 'week' ? WEEK_MAX : MONTH_MAX}
                      selectedId={selectedId} onSelect={onSelect} onMore={onMore} />
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          <Agenda days={days} byDay={byDay} selectedId={selectedId} onSelect={onSelect} />
          {!loading && !hasEvents && (
            <CalendarEmpty
              message={`Sin planes ${view === 'week' ? 'esta' : 'este'} ${unit}`}
              actionLabel={awayFromToday && onToday ? 'Ir a hoy' : undefined}
              onAction={onToday}
            />
          )}
        </div>
      )}
    </section>
  )
}
