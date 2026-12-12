import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { SLOW_KEY, isSlowNetwork } from '../../shared/api/demoLatency'
import { useSession } from '../auth/session'
import { DATASET_KEY, DEMO_DATASETS, demoStore, type DemoDataset } from './demo'

/**
 * SOLO DESARROLLO: alterna entre datos demo y casos extremos (peor caso, vacío, uno, 1.000).
 * No se dibuja en producción, fuera del modo demo, ni sin `?dev=1` en la URL.
 */
export function DemoDataToggle() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [current, setCurrent] = useState<DemoDataset>(() => demoStore.dataset())
  const [slow, setSlow] = useState(isSlowNetwork)

  const isDevParam =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('dev') === '1'

  if (!import.meta.env.DEV || session?.mode !== 'demo' || !isDevParam) return null

  function choose(next: DemoDataset) {
    demoStore.setDataset(next)
    try {
      window.sessionStorage.setItem(DATASET_KEY, next)
    } catch {
      /* se mantiene solo en memoria */
    }
    setCurrent(next)
    void queryClient.invalidateQueries({ queryKey: ['recommendations'] })
    void queryClient.invalidateQueries({ queryKey: ['recommendation'] })
    void queryClient.invalidateQueries({ queryKey: ['materials'] })
    void queryClient.invalidateQueries({ queryKey: ['material'] })
    void queryClient.invalidateQueries({ queryKey: ['simulation'] })
    void queryClient.invalidateQueries({ queryKey: ['simulation-latest'] })
    void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] })
    void queryClient.invalidateQueries({ queryKey: ['purchase-order'] })
    for (const key of ['suppliers', 'plans', 'plan', 'plan-impact', 'movements', 'movement-preview']) {
      void queryClient.invalidateQueries({ queryKey: [key] })
    }
  }

  /** «Red lenta»: las lecturas tardan 1,5 s; se recarga la página para que se vea el skeleton. */
  function toggleSlow() {
    const next = !slow
    try {
      if (next) window.sessionStorage.setItem(SLOW_KEY, '1')
      else window.sessionStorage.removeItem(SLOW_KEY)
    } catch {
      /* se mantiene solo en memoria */
    }
    setSlow(next)
    window.location.reload()
  }

  return (
    <div className="data-toggle" role="group" aria-label="Datos de prueba (solo desarrollo)">
      {DEMO_DATASETS.map((dataset) => (
        <button key={dataset.id} type="button" aria-pressed={current === dataset.id} onClick={() => choose(dataset.id)}>
          {dataset.label}
        </button>
      ))}
      <button type="button" aria-pressed={slow} onClick={toggleSlow}>
        Red lenta (1,5 s)
      </button>
    </div>
  )
}
