import { useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useSession } from '../auth/session'
import { demoAssistant, type DemoEngine } from './demo'

const OPTIONS: ReadonlyArray<{ id: DemoEngine; label: string }> = [
  { id: 'LLM', label: 'LLM' },
  { id: 'RULES', label: 'Sin LLM' },
  { id: 'DOWN', label: 'Caído' },
]

function isDevQueryEnabled(): boolean {
  if (typeof window === 'undefined') return false
  return new URLSearchParams(window.location.search).get('dev') === '1'
}

/**
 * SOLO DESARROLLO: cambia el motor simulado (LLM / sin LLM / caído) para recorrer las variantes del panel.
 * Solo se renderiza en desarrollo, en modo demo y cuando la URL incluye `?dev=1`.
 */
export function EngineControl() {
  const { session } = useSession()
  const queryClient = useQueryClient()
  const [current, setCurrent] = useState<DemoEngine>(demoAssistant.engine)
  const [worst, setWorst] = useState(demoAssistant.worst)

  if (!import.meta.env.DEV || session?.mode !== 'demo' || !isDevQueryEnabled()) return null

  function choose(next: DemoEngine) {
    demoAssistant.engine = next
    setCurrent(next)
    void queryClient.invalidateQueries({ queryKey: ['assistant-status'] })
  }

  return (
    <div className="engine-control" role="group" aria-label="Motor del asistente (solo desarrollo)">
      <span className="eyebrow">Motor · dev</span>
      {OPTIONS.map((option) => (
        <button key={option.id} type="button" aria-pressed={current === option.id} onClick={() => choose(option.id)}>
          {option.label}
        </button>
      ))}
      <button type="button" aria-pressed={worst} onClick={() => { demoAssistant.worst = !worst; setWorst(!worst) }}>
        Peor caso
      </button>
    </div>
  )
}
