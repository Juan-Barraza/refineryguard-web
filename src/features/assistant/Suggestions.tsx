import { useAssistant } from './AssistantProvider'

/** Preguntas de ejemplo como botones. La que habla del registro abierto va primero. */
export function Suggestions({ items, label }: { items: string[]; label?: string }) {
  const { ask, busy } = useAssistant()
  return (
    <div className="suggestions">
      {label && <p className="eyebrow">{label}</p>}
      <ul className="suggestions__list">
        {items.map((text) => (
          <li key={text}>
            <button type="button" className="suggestion" onClick={() => ask(text)} disabled={busy}>
              <span className="suggestion__text">{text}</span>
              <span aria-hidden="true" className="suggestion__arrow">→</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
