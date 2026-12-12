import { useEffect, useRef, useState } from 'react'

/**
 * Devuelve `true` solo si `active` dura más de `delay` ms y, una vez visible, lo mantiene al menos
 * `minVisible` ms. Evita el destello de un skeleton cuando la respuesta llega casi al instante.
 */
export function useDelayedFlag(active: boolean, { delay = 150, minVisible = 400 }: { delay?: number; minVisible?: number } = {}) {
  const [visible, setVisible] = useState(false)
  const shownAt = useRef(0)

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    if (active && !visible) {
      timer = setTimeout(() => {
        shownAt.current = Date.now()
        setVisible(true)
      }, delay)
    } else if (!active && visible) {
      const left = Math.max(0, minVisible - (Date.now() - shownAt.current))
      timer = setTimeout(() => setVisible(false), left)
    }
    return () => clearTimeout(timer)
  }, [active, visible, delay, minVisible])

  return visible
}
