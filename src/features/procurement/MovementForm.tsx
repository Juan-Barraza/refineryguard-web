import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useToast } from '../../shared/components/Toast'
import { isApiError } from '../../shared/errors/ApiError'
import { FieldMessage } from '../../shared/forms/FieldMessage'
import { useFieldValidation } from '../../shared/forms/useFieldValidation'
import { MOVEMENT_TYPE_LABEL } from '../../shared/labels'
import { useSession } from '../auth/session'
import { BalancePreview, type PreviewState } from './BalancePreview'
import { EvidenceField, type EvidenceFile } from './EvidenceField'
import { formatSignedMovement, parseQuantity } from './format'
import { newIdempotencyKey, useMovementPreview, useReceivableOrders, useRegisterMovement, useUndoMovement } from './hooks'
import { MaterialPicker, type PickedMaterial } from './MaterialPicker'
import { PurchaseOrderSelect } from './PurchaseOrderSelect'
import { QuantityField } from './QuantityField'
import type { MovementDraft, MovementType } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

const TYPES: MovementType[] = ['RECEIPT', 'CONSUMPTION', 'ADJUSTMENT']

const COPY: Record<MovementType, { quantity: string; submit: string; done: string; note: string }> = {
  RECEIPT: { quantity: 'Cantidad recibida', submit: 'Registrar recepción', done: 'Recepción registrada', note: 'Observación' },
  CONSUMPTION: { quantity: 'Cantidad consumida', submit: 'Registrar consumo', done: 'Consumo registrado', note: 'Observación' },
  ADJUSTMENT: { quantity: 'Cantidad a ajustar', submit: 'Registrar ajuste', done: 'Ajuste registrado', note: 'Motivo del ajuste (obligatorio)' },
}

/** Selector de opciones excluyentes como `radiogroup`: una parada de tab y flechas para moverse. */
function Segmented<T extends string>({ label, value, options, onChange, disabled, invalid, describedBy, onGroupBlur }: {
  label: string
  value: T | ''
  options: Array<{ id: T; text: string }>
  onChange: (value: T) => void
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  onGroupBlur?: () => void
}) {
  const refs = useRef<Array<HTMLButtonElement | null>>([])
  const current = options.findIndex((option) => option.id === value)

  function onKeyDown(event: KeyboardEvent, index: number) {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!step) return
    event.preventDefault()
    const next = (index + step + options.length) % options.length
    onChange(options[next]!.id)
    refs.current[next]?.focus()
  }

  return (
    <div
      className="pc-segmented"
      role="radiogroup"
      aria-label={label}
      aria-invalid={invalid ? true : undefined}
      aria-describedby={describedBy}
      onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) onGroupBlur?.() }}
    >
      {options.map((option, index) => (
        <button
          key={option.id}
          ref={(node) => { refs.current[index] = node }}
          type="button"
          role="radio"
          aria-checked={option.id === value}
          tabIndex={option.id === value || (current === -1 && index === 0) ? 0 : -1}
          disabled={disabled}
          className={`pc-segmented__option${option.id === value ? ' is-on' : ''}`}
          onClick={() => onChange(option.id)}
          onKeyDown={(event) => onKeyDown(event, index)}
        >
          {option.text}
        </button>
      ))}
    </div>
  )
}

/** «Registrar movimiento» + «Saldo resultante · vista previa» (Figma 11). Solo lo ve quien puede registrar. */
export function MovementForm() {
  const { session, signOut } = useSession()
  const { show } = useToast()
  const uid = useId()
  const demo = session?.mode === 'demo'

  const [type, setType] = useState<MovementType>('RECEIPT')
  const [material, setMaterial] = useState<PickedMaterial | null>(null)
  const [pickerKey, setPickerKey] = useState(0)
  const [chosenOrderId, setOrderId] = useState('')
  const [workOrder, setWorkOrder] = useState('')
  const [direction, setDirection] = useState<'IN' | 'OUT' | ''>('')
  const [quantityText, setQuantityText] = useState('')
  const [note, setNote] = useState('')
  const [evidence, setEvidence] = useState<EvidenceFile | null>(null)
  const [idempotencyKey, setIdempotencyKey] = useState(newIdempotencyKey)

  const register = useRegisterMovement()
  const undo = useUndoMovement()

  const receiving = type === 'RECEIPT'
  const lookup = useReceivableOrders(receiving && material ? material.code : null)
  const orders = lookup.data ?? []
  const loadingOrders = receiving && !!material && lookup.isPending
  const selected = chosenOrderId
    ? orders.find((order) => order.id === chosenOrderId)
    : orders.length === 1 ? orders[0] : undefined
  const orderId = lookup.isError ? '' : selected?.id ?? ''
  const missingOrder = receiving && !!material && !orderId
  const quantity = parseQuantity(quantityText)
  const overLimit = receiving && !!selected && quantity !== null && quantity > selected.quantity
  const quantityIssue = overLimit
    ? 'La cantidad supera el pendiente de la orden.'
    : quantityText.trim() !== '' && quantity === null
      ? 'Escribe una cantidad mayor que cero, con hasta dos decimales.'
      : undefined
  const formRef = useRef<HTMLFormElement>(null)
  // Reglas que ya existían (obligatorio, cantidad > 0 con dos decimales); ahora se dicen en el campo, no solo apagando el botón.
  const validation = useFieldValidation(
    {
      material: material ? undefined : 'Elige el material que entra o sale.',
      orderId: type === 'RECEIPT' && !orderId ? 'Elige la orden que estás recibiendo.' : undefined,
      workOrder: type === 'CONSUMPTION' && !workOrder.trim() ? 'Escribe la orden de trabajo, p. ej. OT-55990.' : undefined,
      direction: type === 'ADJUSTMENT' && !direction ? 'Indica si el ajuste suma o resta.' : undefined,
      quantity: missingOrder ? undefined : quantityText.trim() === '' ? 'Escribe la cantidad.' : quantityIssue,
      note: type === 'ADJUSTMENT' && !note.trim() ? 'Explica el motivo: queda en el registro.' : undefined,
    },
    { formRef },
  )

  const draft = useMemo<MovementDraft | null>(() => {
    if (!material || quantity === null) return null
    if (type === 'RECEIPT' && (!orderId || overLimit)) return null
    if (type === 'ADJUSTMENT' && !direction) return null
    return {
      type, materialCode: material.code, quantity, note: '',
      ...(type === 'RECEIPT' ? { purchaseOrderId: orderId } : {}),
      ...(type === 'ADJUSTMENT' ? { direction: direction as 'IN' | 'OUT' } : {}),
    }
  }, [type, material, quantity, orderId, direction, overLimit])

  const preview = useMovementPreview(draft)
  const ready = preview.data?.data
  const blocked = Boolean(ready?.warnings.some((warning) => warning.blocking))

  let previewState: PreviewState = { kind: 'idle' }
  if (missingOrder) {
    previewState = { kind: 'idle', hint: 'Para ver el saldo necesitas una orden con unidades pendientes.' }
  } else if (overLimit) {
    previewState = { kind: 'idle', hint: 'Revisa la cantidad pendiente antes de registrar la recepción.' }
  }
  if (draft) {
    if (preview.waiting || (preview.isPending && !preview.isError)) previewState = { kind: 'loading' }
    else if (preview.isError) previewState = { kind: 'error', onRetry: () => void preview.refetch() }
    else if (ready === null) previewState = { kind: 'unavailable' }
    else if (ready) previewState = { kind: 'ready', preview: ready }
  }

  const error = register.error
  const status = isApiError(error) ? error.status : error ? 0 : null
  const fields = status === 422 && isApiError(error) ? error.details?.fields ?? {} : {}

  // Tras un 422, el foco va al primer campo con error.
  useEffect(() => {
    if (status !== 422) return
    formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [status, error])

  const pending = register.isPending
  const previewLoading = preview.waiting || previewState.kind === 'loading'
  // Los campos vacíos se explican al pulsar. Una recepción sin saldo pendiente nunca puede enviarse.
  const online = useOnlineStatus()
  const receiptBlocked = receiving && (
    missingOrder || overLimit || lookup.isFetching ||
    (!demo && (previewState.kind !== 'ready' || preview.isFetching))
  )
  const submitDisabled = pending || blocked || previewLoading || !online || receiptBlocked

  function edit(change: () => void) {
    if (register.isError) register.reset()
    change()
  }

  function reset(nextType: MovementType = type) {
    setType(nextType)
    setMaterial(null)
    setPickerKey((key) => key + 1)
    setOrderId('')
    setWorkOrder('')
    setDirection('')
    setQuantityText('')
    setNote('')
    setEvidence(null)
    register.reset()
    validation.reset()
  }

  function changeType(next: MovementType) {
    if (next === type) return
    edit(() => {
      setType(next)
      setOrderId('')
      setWorkOrder('')
      setDirection('')
      setNote('')
      validation.reset()
    })
  }

  function submit(event: React.FormEvent) {
    event.preventDefault()
    if (submitDisabled) return
    if (validation.attempt().length > 0 || !draft) return
    register.mutate(
      { draft: { ...draft, note: note.trim(), ...(type === 'CONSUMPTION' ? { workOrder: workOrder.trim() } : {}) }, idempotencyKey, evidence: demo ? evidence : null },
      {
        onSuccess: (movement) => {
          const message = `${COPY[type].done}: ${formatSignedMovement(movement.quantity, movement.unit)} de ${movement.materialCode}.`
          show(demo ? { message, actionLabel: 'Deshacer', onAction: () => undo(movement.id), duration: 5000 } : { message, duration: 5000 })
          setIdempotencyKey(newIdempotencyKey())
          reset()
        },
        onError: (cause) => {
          if (receiving && isApiError(cause) && cause.status === 409) void lookup.refetch()
          void preview.refetch()
        },
      },
    )
  }

  const unit = material?.unit ?? null
  const workOrderError = fields.workOrder ?? validation.error('workOrder')
  const directionError = fields.direction ?? validation.error('direction')
  const noteError = fields.note ?? validation.error('note')
  const ids = { order: `${uid}-order`, quantity: `${uid}-qty`, work: `${uid}-work`, note: `${uid}-note`, direction: `${uid}-dir` }

  return (
    <div className="pc-grid">
      <form ref={formRef} className="card pc-form" onSubmit={submit} noValidate aria-labelledby={`${uid}-title`}>
        <h2 id={`${uid}-title`}>Registrar movimiento</h2>

        <Segmented
          label="Tipo de movimiento"
          value={type}
          options={TYPES.map((id) => ({ id, text: `${MOVEMENT_TYPE_LABEL[id].icon} ${MOVEMENT_TYPE_LABEL[id].label}` }))}
          onChange={changeType}
          disabled={pending}
        />

        <MaterialPicker
          key={pickerKey}
          selected={material}
          receiving={receiving && !demo}
          onSelect={(next) => edit(() => { setMaterial(next); setOrderId('') })}
          error={fields.materialCode ?? validation.error('material')}
          valid={!missingOrder && validation.valid('material')}
          onBlur={() => validation.touch('material')}
          disabled={pending}
        />

        <div className="pc-row">
          {type === 'RECEIPT' && (
            <PurchaseOrderSelect
              id={ids.order}
              materialCode={material?.code ?? null}
              orders={orders}
              loading={loadingOrders}
              onRetry={lookup.isError ? () => void lookup.refetch() : undefined}
              value={orderId}
              onChange={(next) => edit(() => setOrderId(next))}
              onBlur={() => validation.touch('orderId')}
              error={fields.purchaseOrderId ?? validation.error('orderId')}
              valid={validation.valid('orderId')}
              disabled={pending}
            />
          )}
          {type === 'CONSUMPTION' && (
            <div className="pc-field">
              <label htmlFor={ids.work}>Orden de trabajo</label>
              <input
                id={ids.work} name="workOrder" className="pc-input pc-input--mono" type="text" autoComplete="off" spellCheck={false}
                placeholder="OT-55990" value={workOrder} disabled={pending}
                aria-invalid={workOrderError ? true : undefined} aria-describedby={`${ids.work}-hint`}
                onChange={(event) => edit(() => setWorkOrder(event.target.value))}
                onBlur={() => validation.touch('workOrder')}
              />
              <FieldMessage id={`${ids.work}-hint`} error={workOrderError} valid={validation.valid('workOrder')} />
            </div>
          )}
          {type === 'ADJUSTMENT' && (
            <div className="pc-field">
              <span className="pc-field__label">Sentido</span>
              <Segmented
                label="Sentido del ajuste"
                value={direction}
                options={[{ id: 'IN', text: 'Sumar' }, { id: 'OUT', text: 'Restar' }]}
                onChange={(next) => edit(() => setDirection(next))}
                disabled={pending}
                invalid={Boolean(directionError)}
                describedBy={`${ids.direction}-msg`}
                onGroupBlur={() => validation.touch('direction')}
              />
              <FieldMessage id={`${ids.direction}-msg`} error={directionError} valid={validation.valid('direction')} />
            </div>
          )}
          <QuantityField
            id={ids.quantity}
            label={COPY[type].quantity}
            value={quantityText}
            unit={unit}
            onChange={(next) => edit(() => setQuantityText(next))}
            onBlur={() => validation.touch('quantity')}
            error={missingOrder ? undefined : fields.quantity ?? quantityIssue ?? validation.error('quantity')}
            valid={!missingOrder && !blocked && validation.valid('quantity')}
            disabled={pending || missingOrder}
          />
        </div>

        {demo && <EvidenceField value={evidence} onChange={setEvidence} disabled={pending} />}

        <div className="pc-field">
          <label htmlFor={ids.note}>{COPY[type].note}</label>
          <input
            id={ids.note} name="note" className="pc-input" type="text" autoComplete="off" value={note} disabled={pending} maxLength={240}
            aria-required={type === 'ADJUSTMENT'} aria-invalid={noteError ? true : undefined} aria-describedby={`${ids.note}-msg`}
            placeholder={type === 'RECEIPT' ? 'Recepción completa en portería, Bodega 2' : undefined}
            onChange={(event) => edit(() => setNote(event.target.value))}
            onBlur={() => validation.touch('note')}
          />
          <FieldMessage id={`${ids.note}-msg`} error={noteError} valid={validation.valid('note')} />
        </div>

        {error && !Object.keys(fields).length && (
          <div className="pc-form__error" role="alert">
            {status === 409 ? (
              <p><strong>El saldo cambió.</strong> {isApiError(error) && error.details?.message ? `${error.details.message} ` : ''}Revisa la vista previa y vuelve a intentarlo.</p>
            ) : status === 403 ? (
              <p><strong>Sin permiso para registrar.</strong> Los movimientos los registra Bodega.</p>
            ) : status === 401 ? (
              <>
                <p><strong>Tu sesión expiró.</strong> Vuelve a entrar; guardamos esta pantalla para retomarla.</p>
                <button type="button" className="btn-secondary" onClick={signOut}>Entrar de nuevo</button>
              </>
            ) : status === 422 ? (
              <p><strong>Revisa los datos.</strong> {error.message}</p>
            ) : (
              <p><strong>No pudimos registrarlo.</strong> Lo que escribiste se conserva; inténtalo de nuevo en un momento.</p>
            )}
          </div>
        )}

        <OfflineNote text="Necesitas conexión para registrar." />
        <div className="pc-form__actions">
          <button type="button" className="btn-secondary" onClick={() => reset()} disabled={pending}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={submitDisabled} title={online ? undefined : OFFLINE_TITLE} aria-busy={pending}>
            {pending ? 'Procesando…' : COPY[type].submit}
          </button>
        </div>
      </form>

      <BalancePreview state={previewState} />
    </div>
  )
}
