import type { ReactNode } from 'react'
import { formatBogotaDateTime12h, formatBogotaStamp, formatCivilDateFull, formatInteger, shortName } from '../../shared/formatters'
import { ACTION_LABEL } from '../../shared/labels'
import { ROLES, type Role } from '../../shared/types/roles'
import { useSession } from '../auth/session'
import { CheckIcon, DashedArrowIcon, EyeIcon, LockIcon } from '../../shared/components/icons'
import { recommendationPermissions, roleView, type RecommendationPermissions } from './permissions'
import type { RecommendationActionType, RecommendationDetail } from './types'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { OFFLINE_TITLE, OfflineNote } from '../../shared/components/OfflineNote'

const AREA: Partial<Record<Role, string>> = { MAINTENANCE: 'Mantenimiento', MANAGER: 'Gerencia', ADMIN: 'Administración' }

function roleArea(role: Role): string {
  return AREA[role] ?? ROLES.find((item) => item.id === role)?.area ?? role
}

function ActionBar({
  permissions,
  onAction,
}: {
  permissions: RecommendationPermissions
  onAction: (kind: RecommendationActionType) => void
}) {
  const hint = permissions.approve === 'blocked'
  const online = useOnlineStatus()
  const offlineTitle = online ? undefined : OFFLINE_TITLE
  return (
    <div className="proposal__actions-wrap">
      <div className="proposal__actions">
        {permissions.reject !== 'hidden' && (
          <button type="button" className="btn-danger" disabled={!online} title={offlineTitle} onClick={() => onAction('reject')}>Rechazar</button>
        )}
        {permissions.validate !== 'hidden' && (
          <button type="button" className="btn-primary" disabled={!online} title={offlineTitle} onClick={() => onAction('validate')}>Validar</button>
        )}
        {permissions.approve !== 'hidden' && (
          <button
            type="button"
            className="btn-primary"
            disabled={permissions.approve === 'blocked' || !online}
            title={offlineTitle}
            aria-describedby={hint ? 'approve-hint' : undefined}
            onClick={() => onAction('approve')}
          >
            Aprobar
          </button>
        )}
      </div>
      <OfflineNote text="Necesitas conexión para validar, aprobar o rechazar." />
      {hint && <p id="approve-hint" className="proposal__hint">Pendiente de validación de Ingeniería.</p>}
    </div>
  )
}

function DecisionNote({ detail }: { detail: RecommendationDetail }) {
  const { session } = useSession()
  const { decision } = detail
  if (!decision) return null
  const mine = Boolean(session && decision.byRole === session.role && shortName(session.name) === shortName(decision.by))
  const verb = decision.kind === 'approved' ? 'Aprobada' : decision.kind === 'validated' ? 'Validada' : 'Rechazada'
  return (
    <div className={`proposal__note proposal__note--${decision.kind}`} role="status">
      <p className="proposal__note-title">
        {decision.kind !== 'rejected' && <CheckIcon size={16} />}
        {verb} por {mine ? 'ti' : shortName(decision.by)} · {formatBogotaDateTime12h(decision.at)}
      </p>
      {decision.kind === 'rejected' ? (
        <p className="proposal__note-text">«{decision.reason}»</p>
      ) : (
        decision.followUp && <p className="proposal__note-text">{decision.followUp}</p>
      )}
    </div>
  )
}

function RoleNotice({ role, idle }: { role: Role; idle: boolean }) {
  return (
    <div className="proposal__note proposal__note--info">
      <p className="proposal__note-title">
        <LockIcon size={16} />
        {idle
          ? 'No hay acciones para tu rol en esta etapa.'
          : `Tu rol (${roleArea(role)}) puede consultar esta recomendación, pero no aprobarla.`}
      </p>
      {!idle && (
        <p className="proposal__note-text">
          Si abres el enlace de aprobación directamente, verás «Sin acceso» (403).
        </p>
      )}
    </div>
  )
}

function AuditLog({ detail }: { detail: RecommendationDetail }) {
  return (
    <section className="proposal__audit" aria-labelledby="audit-title">
      <h3 id="audit-title" className="proposal__box-label">Registro de auditoría</h3>
      <ul>
        {detail.audit.map((entry, index) => (
          <li key={`${entry.at}-${index}`}>
            {formatBogotaStamp(entry.at)} · {entry.actor} {entry.text}
          </li>
        ))}
      </ul>
    </section>
  )
}

export function AuditBanner() {
  return (
    <p className="audit-banner">
      <EyeIcon size={16} />
      <strong>Modo solo lectura · Auditoría</strong>
      <span>Ves toda la información y su trazabilidad; no hay acciones de escritura.</span>
    </p>
  )
}

interface Props {
  detail: RecommendationDetail
  onAction: (kind: RecommendationActionType) => void
}

export function ProposalCard({ detail, onAction }: Props) {
  const { session } = useSession()
  const role = session!.role
  const permissions = recommendationPermissions(role, detail.status)
  const view = roleView(role)
  const decided = detail.status === 'APPROVED' || detail.status === 'REJECTED'
  const actionable = permissions.validate !== 'hidden' || permissions.approve !== 'hidden' || permissions.reject !== 'hidden'
  const iValidated = detail.status === 'VALIDATED' && detail.decision?.kind === 'validated' && detail.decision.byRole === role

  let footer: ReactNode
  if (decided || iValidated) footer = <DecisionNote detail={detail} />
  else if (actionable) footer = <ActionBar permissions={permissions} onAction={onAction} />
  else if (view === 'consult') footer = <RoleNotice role={role} idle={false} />
  else if (view === 'actor') footer = <RoleNotice role={role} idle />
  else footer = null

  return (
    <section className="proposal" aria-labelledby="proposal-title">
      <h2 id="proposal-title" className="proposal__eyebrow">Acción propuesta</h2>
      <p className={`action-chip action-chip--${detail.action} proposal__action`}>
        <DashedArrowIcon size={16} />
        {ACTION_LABEL[detail.action]} · {detail.action}
      </p>

      <p className="proposal__quantity">
        {detail.quantity == null ? (
          <span className="proposal__quantity-empty">Sin evidencia</span>
        ) : (
          <>
            <strong>{formatInteger(detail.quantity)}</strong>
            <span>{detail.unit}</span>
          </>
        )}
      </p>

      <dl className="proposal__facts">
        <div>
          <dt>Fecha objetivo</dt>
          <dd>{formatCivilDateFull(detail.targetDate)}</dd>
        </div>
        <div>
          <dt>Responsable</dt>
          <dd>{detail.owner ?? '—'}</dd>
        </div>
      </dl>

      <div className="proposal__box">
        <h3 className="proposal__box-label">Motivo</h3>
        <p>{detail.reason ?? 'Sin evidencia'}</p>
      </div>

      {footer}
      {view === 'readonly-audit' && <AuditLog detail={detail} />}
    </section>
  )
}
