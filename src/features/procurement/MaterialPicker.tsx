import { useEffect, useId, useRef, useState } from 'react'
import { FieldMessage } from '../../shared/forms/FieldMessage'
import { useMaterials } from '../materials/hooks'
import type { MaterialListItem } from '../materials/types'
import { formatMovementQuantity } from './format'

export interface PickedMaterial {
  code: string
  description: string
  unit: string
}

interface Props {
  receiving: boolean
  selected: PickedMaterial | null
  onSelect: (material: PickedMaterial | null) => void
  error?: string
  valid?: boolean
  onBlur?: () => void
  disabled?: boolean
}

const PAGE_SIZE = 8

/** Combobox ARIA (patrón lista): escribe, baja con ↓, elige con Enter y cierra con Esc. Busca en el catálogo de Materiales. */
export function MaterialPicker({ receiving, selected, onSelect, onBlur, error, valid, disabled }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const hintId = `${id}-hint`
  const wrapper = useRef<HTMLDivElement>(null)
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  // El campo muestra la selección vigente. Para vaciarlo al reiniciar el formulario, quien lo usa cambia la `key`.
  useEffect(() => {
    if (selected) setText(`${selected.code} · ${selected.description}`)
  }, [selected])

  useEffect(() => {
    if (selected) return
    const timer = window.setTimeout(() => setTerm(text.trim()), 250)
    return () => window.clearTimeout(timer)
  }, [text, selected])

  const query = useMaterials({ q: term || undefined, sort: 'code', preferInTransit: receiving, page: 1, pageSize: PAGE_SIZE }, { enabled: open && !selected })
  const searching = query.isPending || query.isPlaceholderData || term !== text.trim()
  const items: MaterialListItem[] = searching || query.isError ? [] : query.data?.data.items ?? []

  useEffect(() => setActive(0), [term])

  useEffect(() => {
    function onPointer(event: PointerEvent) {
      if (wrapper.current && !wrapper.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer)
    return () => document.removeEventListener('pointerdown', onPointer)
  }, [])

  function choose(item: MaterialListItem) {
    onSelect({ code: item.code, description: item.description, unit: item.unit })
    setOpen(false)
  }

  function onKeyDown(event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      if (!open) setOpen(true)
      else setActive((index) => Math.min(index + 1, Math.max(items.length - 1, 0)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter' && open && !selected) {
      event.preventDefault()
      if (items[active]) choose(items[active])
    } else if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    }
  }

  const showList = open && !selected
  const status = searching ? 'Buscando…' : query.isError ? 'No pudimos buscar. Inténtalo de nuevo.' : items.length === 0 ? 'Sin coincidencias' : null

  return (
    <div className="pc-field pc-picker" ref={wrapper}>
      <label htmlFor={id}>Material</label>
      <input
        id={id}
        name="material"
        role="combobox"
        type="text"
        className="pc-input"
        autoComplete="off"
        spellCheck={false}
        placeholder="Código o descripción"
        value={text}
        disabled={disabled}
        aria-expanded={showList}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={showList && items[active] ? `${id}-opt-${active}` : undefined}
        aria-invalid={error ? true : undefined}
        aria-describedby={hintId}
        onFocus={() => setOpen(true)}
        onBlur={() => { setOpen(false); onBlur?.() }}
        onChange={(event) => {
          if (selected) onSelect(null)
          setText(event.target.value)
          setOpen(true)
        }}
        onKeyDown={onKeyDown}
      />
      {showList && (
        <ul id={listId} role="listbox" aria-label="Materiales" className="pc-picker__list">
          {status && <li className="pc-picker__status" role="presentation">{status}</li>}
          {items.map((item, index) => (
            <li
              key={item.code}
              id={`${id}-opt-${index}`}
              role="option"
              aria-selected={index === active}
              className={`pc-picker__option${index === active ? ' is-active' : ''}`}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => choose(item)}
              onMouseMove={() => setActive(index)}
            >
              <span className="pc-picker__code" translate="no">{item.code}</span>
              <span className="pc-picker__desc" title={item.description}>{item.description}</span>
              <span className={receiving ? 'pc-picker__stock pc-picker__pending' : 'pc-picker__stock'}>
                {receiving
                  ? item.inTransit > 0 ? `Por recibir · ${formatMovementQuantity(item.inTransit, item.unit)}` : 'Sin pendientes'
                  : formatMovementQuantity(item.stockOnHand, item.unit)}
              </span>
            </li>
          ))}
        </ul>
      )}
      <FieldMessage id={hintId} error={error} valid={valid} hint={selected ? undefined : 'Escribe para buscar en el catálogo'} />
    </div>
  )
}
