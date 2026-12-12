/**
 * SOLO DESARROLLO: simula una red lenta en las lecturas del modo demo para poder ver los skeletons
 * (en demo todo resuelve al instante). Se activa con el botón «Red lenta (1,5 s)» del selector de
 * datos de prueba; fuera de desarrollo no hace nada.
 */
export const SLOW_KEY = 'previa.demo-slow'
export const SLOW_MS = 1500

export function isSlowNetwork(): boolean {
  if (!import.meta.env.DEV) return false
  try {
    return window.sessionStorage.getItem(SLOW_KEY) === '1'
  } catch {
    return false
  }
}

export function demoLatency(): Promise<void> | undefined {
  return isSlowNetwork() ? new Promise<void>((resolve) => setTimeout(resolve, SLOW_MS)) : undefined
}
