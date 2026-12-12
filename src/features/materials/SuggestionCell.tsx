import { Link } from 'react-router-dom'
import { formatInteger } from '../../shared/formatters'
import type { Suggestion } from './types'

const WORD: Record<string, string> = {
  EXPEDITE: 'acelerar',
  REVIEW_PLAN: 'revisar plan',
  REVIEW_POLICY: 'revisar política',
}

/** Lo que Core sugiere, tal cual: la interfaz solo lo presenta. */
export function suggestionView(suggestion: Suggestion | null): { text: string; tone: 'buy' | 'zero' | 'note' | 'plan' | 'empty'; sr?: string } {
  if (!suggestion) return { text: '—', tone: 'empty', sr: 'Sin sugerencia' }
  if (suggestion.planRef) return { text: `Plan ${suggestion.planRef}`, tone: 'plan' }
  const word = WORD[suggestion.action]
  if (word) return { text: `— ${word}`, tone: 'note' }
  if (suggestion.quantity != null && suggestion.quantity > 0) return { text: formatInteger(suggestion.quantity), tone: 'buy' }
  return { text: '0', tone: 'zero' }
}

export function SuggestionCell({ suggestion }: { suggestion: Suggestion | null }) {
  const view = suggestionView(suggestion)
  if (view.tone === 'plan' && suggestion?.planRef) {
    // Las filas de las tablas se abren con clic: el enlace al plan no debe abrir también el material.
    return (
      <span className="suggestion suggestion--plan">
        <Link to={`/maintenance?plan=${encodeURIComponent(suggestion.planRef)}`} className="suggestion__link" onClick={(event) => event.stopPropagation()}>
          {view.text}
        </Link>
      </span>
    )
  }
  return (
    <span className={`suggestion suggestion--${view.tone}`}>
      {view.sr ? <span className="sr-only">{view.sr}</span> : null}
      <span aria-hidden={view.sr ? 'true' : undefined}>{view.text}</span>
    </span>
  )
}
