import { useRef, useState, type KeyboardEvent } from 'react'

/** Lo que cada `<tr>` recibe del hook. */
export interface RowKeyboardProps {
  tabIndex: number
  onFocus: () => void
  ref: (node: HTMLTableRowElement | null) => void
}

/**
 * Navegación con teclado de una tabla de filas abribles. Un solo punto de tabulación (la fila activa);
 * ↑/↓ mueven el foco, Home/End saltan, Enter abre. Tab sigue saliendo de la tabla con normalidad.
 */
export function useRowKeyboard<T>(items: T[], onOpen: (item: T) => void) {
  const [active, setActive] = useState(0)
  const rows = useRef<Array<HTMLTableRowElement | null>>([])
  const current = Math.min(active, Math.max(0, items.length - 1))

  function move(index: number) {
    const next = Math.max(0, Math.min(items.length - 1, index))
    setActive(next)
    rows.current[next]?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTableSectionElement>) {
    // Solo cuando el foco está en la fila misma, no en un control interno.
    if (!(event.target instanceof HTMLTableRowElement)) return
    switch (event.key) {
      case 'ArrowDown': event.preventDefault(); move(current + 1); break
      case 'ArrowUp': event.preventDefault(); move(current - 1); break
      case 'Home': event.preventDefault(); move(0); break
      case 'End': event.preventDefault(); move(items.length - 1); break
      case 'Enter': {
        const item = items[current]
        if (item) { event.preventDefault(); onOpen(item) }
        break
      }
    }
  }

  return {
    onKeyDown,
    /** Propiedades para cada `<tr>`: el índice activo, su foco y la referencia. */
    rowProps(index: number): RowKeyboardProps {
      return {
        tabIndex: index === current ? 0 : -1,
        onFocus: () => setActive(index),
        ref: (node: HTMLTableRowElement | null) => { rows.current[index] = node },
      }
    },
  }
}
