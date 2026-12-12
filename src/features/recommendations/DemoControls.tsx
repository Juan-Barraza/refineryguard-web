import { useState } from 'react'
import { demoControls } from './demo'

interface Props {
  /** Qué interruptores mostrar según la pantalla. */
  show: Array<'conflict' | 'analysis'>
}

/** Solo modo demo: permite recorrer los casos de error sin servidor real. */
export function DemoControls({ show }: Props) {
  const [conflict, setConflict] = useState(demoControls.conflictNext)
  const [analysis, setAnalysis] = useState(demoControls.analysisFails)
  return (
    <fieldset className="demo-controls">
      <legend>Controles de demo</legend>
      {show.includes('conflict') && (
        <label>
          <input
            type="checkbox"
            checked={conflict}
            onChange={(event) => {
              demoControls.conflictNext = event.target.checked
              setConflict(event.target.checked)
            }}
          />
          Simular que otra persona cambió la recomendación (409)
        </label>
      )}
      {show.includes('analysis') && (
        <label>
          <input
            type="checkbox"
            checked={analysis}
            onChange={(event) => {
              demoControls.analysisFails = event.target.checked
              setAnalysis(event.target.checked)
            }}
          />
          Simular que el próximo análisis falla
        </label>
      )}
    </fieldset>
  )
}
