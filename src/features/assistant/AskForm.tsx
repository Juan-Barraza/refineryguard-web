import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { useAssistant } from './AssistantProvider'

export const MAX_QUESTION = 500
const COUNTER_FROM = 400
const MAX_HEIGHT = 22 * 4

/** Campo de pregunta: Enter envía, Mayús+Enter salta de línea, crece hasta 4 líneas. */
export function AskForm() {
  const { ask, busy, draft, clearDraft } = useAssistant()
  const [value, setValue] = useState('')
  const field = useRef<HTMLTextAreaElement>(null)
  const messageId = useId()
  const counterId = useId()

  // Tras un 422 la pregunta vuelve al campo, con el mensaje, y el foco también.
  useEffect(() => {
    if (!draft) return
    setValue(draft.text)
    field.current?.focus()
  }, [draft])

  // Con puntero fino el foco va al campo; en táctil no, para no abrir el teclado sobre las sugerencias.
  useEffect(() => {
    if (window.matchMedia?.('(pointer: fine)').matches) field.current?.focus()
  }, [])

  useLayoutEffect(() => {
    const el = field.current
    if (!el) return
    el.style.height = 'auto'
    // Con el <dialog> aún sin abrir no hay medida (0): se deja la altura natural de una línea.
    if (el.scrollHeight === 0) return
    el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
  }, [value])

  const canSend = value.trim().length > 0 && !busy

  function submit(event?: FormEvent) {
    event?.preventDefault()
    if (!canSend) return
    ask(value)
    setValue('')
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return
    event.preventDefault()
    submit()
  }

  const described = [draft ? messageId : null, value.length >= COUNTER_FROM ? counterId : null].filter(Boolean).join(' ') || undefined

  return (
    <form className="ask-form" onSubmit={submit} noValidate>
      <div className="ask-form__box">
        <textarea
          ref={field}
          className="ask-form__field"
          name="question"
          rows={1}
          value={value}
          maxLength={MAX_QUESTION}
          spellCheck
          autoComplete="off"
          aria-label="Tu pregunta"
          aria-invalid={draft ? true : undefined}
          aria-describedby={described}
          placeholder="Pregunta sobre un material, una orden o un plan…"
          onChange={(event) => {
            setValue(event.target.value)
            if (draft) clearDraft()
          }}
          onKeyDown={onKeyDown}
        />
        <button type="submit" className="ask-form__send" aria-label="Enviar pregunta" disabled={!canSend}>
          <span aria-hidden="true">↑</span>
        </button>
      </div>
      <div className="ask-form__meta">
        {draft && (
          <p id={messageId} className="ask-form__error" role="alert">
            {draft.message}
          </p>
        )}
        {value.length >= COUNTER_FROM && (
          <p id={counterId} className="ask-form__counter">
            {value.length}/{MAX_QUESTION}
          </p>
        )}
      </div>
    </form>
  )
}
