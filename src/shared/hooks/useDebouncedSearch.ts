import { useEffect, useRef, useState } from 'react'

/**
 * Texto de búsqueda que se escribe sin tocar la URL a cada tecla: confirma el valor tras una pausa.
 * `committed` es el valor que hoy vive en la URL; si cambia desde fuera (limpiar filtros), el campo lo sigue.
 */
export function useDebouncedSearch(committed: string | undefined, commit: (value: string | undefined) => void, delay = 300) {
  const [search, setSearch] = useState(committed ?? '')
  const latest = useRef(commit)
  latest.current = commit

  useEffect(() => setSearch(committed ?? ''), [committed])
  useEffect(() => {
    const next = search.trim()
    if (next === (committed ?? '')) return
    const timer = setTimeout(() => latest.current(next || undefined), delay)
    return () => clearTimeout(timer)
    // Solo reacciona a lo que la persona escribe.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  return [search, setSearch, () => setSearch('')] as const
}
