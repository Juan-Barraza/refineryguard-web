import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Validación en línea sin librerías. El formulario calcula `errors` en cada render con las reglas que ya
 * existen (obligatorio, cantidad > 0…); el hook decide cuándo mostrarlas:
 *  - al salir del campo (`touch`) o tras un intento de envío (`attempt`);
 *  - si el campo ya mostraba un error, se revalida en cada cambio y, al corregirlo, pasa a «válido».
 * Los errores 422 del servidor los gestiona el formulario aparte y tienen prioridad.
 */
export function useFieldValidation<K extends string>(
  errors: Record<K, string | undefined>,
  options: { formRef?: RefObject<HTMLElement | null> } = {},
) {
  const [touched, setTouched] = useState<ReadonlySet<K>>(() => new Set())
  const [attempted, setAttempted] = useState(false)
  const [hadError, setHadError] = useState<ReadonlySet<K>>(() => new Set())
  const [focusTick, setFocusTick] = useState(0)
  const { formRef } = options

  const isShown = (key: K) => attempted || touched.has(key)

  const keys = Object.keys(errors) as K[]
  const signature = keys.map((key) => `${key}:${isShown(key) && errors[key] ? 1 : 0}`).join('|')
  useEffect(() => {
    const fresh = keys.filter((key) => isShown(key) && errors[key] && !hadError.has(key))
    if (fresh.length) setHadError((prev) => new Set([...prev, ...fresh]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signature])

  const touch = useCallback((key: K) => {
    setTouched((prev) => (prev.has(key) ? prev : new Set(prev).add(key)))
  }, [])

  /** Marca todos los campos. Devuelve los inválidos; si hay alguno, el foco irá al primero tras el render. */
  const attempt = useCallback((): K[] => {
    setAttempted(true)
    const invalid = (Object.keys(errors) as K[]).filter((key) => errors[key])
    if (invalid.length) setFocusTick((tick) => tick + 1)
    return invalid
  }, [errors])

  const lastTick = useRef(0)
  useEffect(() => {
    if (focusTick === lastTick.current) return
    lastTick.current = focusTick
    const first = formRef?.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)')
    // Un grupo (p. ej. `radiogroup`) no recibe foco: se enfoca su primer control.
    const target = first && (first.tabIndex >= 0 ? first : first.querySelector<HTMLElement>('[tabindex="0"], button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled)'))
    target?.focus()
  }, [focusTick, formRef])

  const reset = useCallback(() => {
    setTouched(new Set())
    setAttempted(false)
    setHadError(new Set())
  }, [])

  return {
    /** Error local visible de un campo. */
    error: (key: K) => (isShown(key) ? errors[key] : undefined),
    /** El campo tuvo un error y ahora está bien. */
    valid: (key: K) => hadError.has(key) && !errors[key],
    touch,
    attempt,
    reset,
  }
}
