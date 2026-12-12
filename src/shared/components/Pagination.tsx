import { formatInteger } from '../formatters'
import { ChevronLeftIcon, ChevronRightIcon } from './icons'

interface Props {
  page: number
  pageSize: number
  total: number
  onPage: (page: number) => void
  /** Muestra «↑ ↓ moverse · Enter abrir»; apágalo si las filas no se abren con teclado. */
  keyboardHint?: boolean
}

/** 1 2 3 … 15, siempre con la primera, la última y la vecindad de la actual. */
export function pageItems(current: number, pages: number): Array<number | 'gap'> {
  if (pages <= 5) return Array.from({ length: pages }, (_, i) => i + 1)
  const keep = new Set([1, pages, current - 1, current, current + 1])
  if (current <= 2) keep.add(3)
  if (current >= pages - 1) keep.add(pages - 2)
  const sorted = [...keep].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b)
  const items: Array<number | 'gap'> = []
  sorted.forEach((n, i) => {
    if (i > 0 && n - sorted[i - 1]! > 1) items.push('gap')
    items.push(n)
  })
  return items
}

export function Pagination({ page, pageSize, total, onPage, keyboardHint = true }: Props) {
  const pages = Math.max(1, Math.ceil(total / pageSize))
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1
  const to = Math.min(total, page * pageSize)

  return (
    <div className="pager">
      <p className="pager__count" aria-live="polite">
        Mostrando {formatInteger(from)}–{formatInteger(to)} de {formatInteger(total)}
      </p>
      <nav className="pager__nav" aria-label="Paginación">
        <button type="button" className="page-btn" onClick={() => onPage(page - 1)} disabled={page <= 1} aria-label="Página anterior">
          <ChevronLeftIcon size={16} />
        </button>
        {pageItems(page, pages).map((item, index) =>
          item === 'gap' ? (
            <span key={`gap-${index}`} className="page-btn page-btn--gap" aria-hidden="true">…</span>
          ) : (
            <button
              key={item}
              type="button"
              className="page-btn"
              aria-current={item === page ? 'page' : undefined}
              aria-label={`Página ${item}`}
              onClick={() => onPage(item)}
            >
              {item}
            </button>
          ),
        )}
        <button type="button" className="page-btn" onClick={() => onPage(page + 1)} disabled={page >= pages} aria-label="Página siguiente">
          <ChevronRightIcon size={16} />
        </button>
      </nav>
      {keyboardHint ? <KeyboardHint /> : <span aria-hidden="true" />}
    </div>
  )
}

export function KeyboardHint() {
  return (
    <p className="kbd-hint">
      <kbd>↑</kbd> <kbd>↓</kbd> <span>moverse</span> <kbd>Enter</kbd> <span>abrir</span>
    </p>
  )
}
