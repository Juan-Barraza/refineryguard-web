import { useId, useRef, useState } from 'react'
import { evidenceProblem, formatFileSize } from './format'
import { FieldMessage } from '../../shared/forms/FieldMessage'

export interface EvidenceFile {
  name: string
  size: number
}

interface Props {
  value: EvidenceFile | null
  onChange: (file: EvidenceFile | null) => void
  /** En modo core la carga queda pendiente del contrato: el campo se deshabilita con una nota. */
  uploadAvailable: boolean
  disabled?: boolean
}

/** Evidencia (PDF, JPG o PNG hasta 10 MB). En demo solo guarda nombre y tamaño; nada se sube. */
export function EvidenceField({ value, onChange, uploadAvailable, disabled }: Props) {
  const id = useId()
  const noteId = `${id}-note`
  const input = useRef<HTMLInputElement>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const locked = !uploadAvailable || disabled

  function pick(files: FileList | null) {
    const file = files?.[0]
    if (!file) return
    const issue = evidenceProblem(file)
    setProblem(issue)
    if (!issue) onChange({ name: file.name, size: file.size })
    if (input.current) input.current.value = ''
  }

  return (
    <div className="pc-field">
      <label htmlFor={id}>Evidencia</label>
      <div className="pc-evidence">
        <input
          ref={input}
          id={id}
          className="sr-only"
          type="file"
          name="evidence"
          accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
          disabled={locked}
          aria-describedby={noteId}
          onChange={(event) => pick(event.target.files)}
        />
        {value ? (
          <p className="pc-evidence__file">
            <span className="pc-evidence__name" title={value.name} translate="no">{value.name}</span>
            <span className="pc-evidence__size">· {formatFileSize(value.size)}</span>
            <button type="button" className="pc-evidence__remove" onClick={() => { onChange(null); setProblem(null) }} disabled={disabled} aria-label={`Quitar ${value.name}`}>✕</button>
          </p>
        ) : (
          <button type="button" className="btn-secondary pc-evidence__pick" onClick={() => input.current?.click()} disabled={locked}>
            Adjuntar archivo
          </button>
        )}
      </div>
      <FieldMessage id={noteId} error={problem ?? undefined} hint={uploadAvailable ? 'PDF, JPG o PNG · hasta 10 MB' : 'La carga de evidencia estará disponible cuando Core la defina.'} />
    </div>
  )
}
