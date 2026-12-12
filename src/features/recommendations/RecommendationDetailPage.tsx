import { NextDecision } from '../operations/CoreActions'
import { useEffect, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { Skeleton } from '../../shared/components/Skeleton'
import { StateCard, stateKindForStatus } from '../../shared/components/StateCard'
import { useToast } from '../../shared/components/Toast'
import { isApiError } from '../../shared/errors/ApiError'
import { RISK_META } from '../../shared/labels'
import { useSession } from '../auth/session'
import { ActionDialog } from './ActionDialog'
import { ApprovalFlow } from './ApprovalFlow'
import { DemoControls } from './DemoControls'
import { DemoDataToggle } from './DemoDataToggle'
import { EvidencePanel, evidenceRows } from './EvidencePanel'
import { useRecommendation, useUndoRecommendation } from './hooks'
import { hasActions, recommendationPermissions, roleView } from './permissions'
import { AuditBanner, ProposalCard } from './ProposalCard'
import { StockProjectionChart } from './StockProjectionChart'
import type { RecommendationActionType, RecommendationDetail } from './types'
import './recommendations.css'
import { LoadingRegion } from '../../shared/components/LoadingRegion'

function DetailSkeleton() {
  return (
    <LoadingRegion label="la recomendación" minHeight={640} className="recs recs--detail">
      <div className="detail-hero" aria-hidden="true">
        <Skeleton width={220} height={14} />
        <Skeleton width={520} height={44} />
        <Skeleton width={360} height={24} radius={999} />
      </div>
      <div className="detail-grid" aria-hidden="true">
        {[0, 1, 2].map((i) => (
          <div className="card detail-card" key={i}><Skeleton width={140} height={22} /><Skeleton height={14} /><Skeleton height={14} /><Skeleton height={14} /><Skeleton height={14} /></div>
        ))}
      </div>
    </LoadingRegion>
  )
}

const SUCCESS_TEXT: Record<RecommendationActionType, string> = {
  approve: 'Aprobaste',
  validate: 'Validaste',
  reject: 'Rechazaste',
}

export function RecommendationDetailPage() {
  const { id = '' } = useParams()
  const location = useLocation()
  const navigate = useNavigate()
  const backSearch = (location.state as { backSearch?: string } | null)?.backSearch ?? ''
  const { session, signOut } = useSession()
  const { show } = useToast()
  const { data, isPending, error, refetch } = useRecommendation(id)
  const undo = useUndoRecommendation(id)
  const [dialog, setDialog] = useState<RecommendationActionType | null>(null)

  // 401: se cierra la sesión y el login devuelve a esta ruta.
  const unauthorized = isApiError(error) && error.status === 401
  useEffect(() => {
    if (unauthorized) signOut()
  }, [unauthorized, signOut])

  if (isPending) return <DetailSkeleton />

  if (error || !data) {
    const status = isApiError(error) ? error.status : null
    const kind = stateKindForStatus(status)
    return (
      <div className="recs recs--detail">
        <div className="recs__state">
          {kind === '401' ? (
            <StateCard kind="401" headingLevel={1} actionLabel="Entrar de nuevo" onAction={signOut} />
          ) : kind === '403' ? (
            <StateCard kind="403" headingLevel={1} primary actionLabel="Ir al Centro de mando" onAction={() => navigate('/dashboard')} />
          ) : kind === '404' ? (
            <StateCard kind="404" headingLevel={1} title={`No encontramos ${id}`} primary actionLabel="Volver a recomendaciones" onAction={() => navigate('/recommendations')} secondaryLabel="Ir al Centro de mando" onSecondary={() => navigate('/dashboard')}>
              Puede que ya no exista o que el enlace esté incompleto.
            </StateCard>
          ) : (
            <StateCard kind={kind} headingLevel={1} title="No pudimos cargar la recomendación" actionLabel="Reintentar" onAction={() => void refetch()} />
          )}
        </div>
      </div>
    )
  }

  const detail: RecommendationDetail = data.data
  const risk = RISK_META[detail.risk]
  const role = session!.role
  const rows = evidenceRows(detail.evidence, detail.unit)
  const canAct = hasActions(recommendationPermissions(role, detail.status))

  function done(kind: RecommendationActionType, updated: RecommendationDetail) {
    setDialog(null)
    const notified = data!.isDemo && updated.decision?.followUp ? ` ${updated.decision.followUp}` : ''
    show({
      message: `${SUCCESS_TEXT[kind]} ${updated.id}.${notified}`,
      actionLabel: data!.isDemo ? 'Deshacer' : undefined,
      onAction: data!.isDemo ? undo : undefined,
    })
  }

  return (
    <div className="recs recs--detail">
      {roleView(role) === 'readonly-audit' && <AuditBanner />}

      <header className="detail-hero">
        <nav aria-label="Ruta" className="breadcrumb">
          <Link to={`/recommendations${backSearch}`}>Recomendaciones</Link>
          <span aria-hidden="true">/</span>
          <span className="breadcrumb__current" aria-current="page">{detail.id} · versión {detail.version}{detail.coreStatus && " · "+detail.coreStatus}</span>
        </nav>
        <h1>{detail.title}</h1>
        <p className="detail-hero__sub">
          <span>
            <Link to={`/materials/${encodeURIComponent(detail.materialCode)}`} className="material-link">{detail.materialCode}</Link>
            {' · '}
            {detail.description}
          </span>
          <span className="meta-chip">Clase {detail.materialClass}</span>
          <span className="meta-chip">{detail.unit}</span>
          <span className={`risk-chip risk-chip--${detail.risk}`}>
            <span aria-hidden="true">{risk.icon}</span> {risk.label}
          </span>
        </p>
      </header>

      <div className="detail-grid">
        <EvidencePanel rows={rows} />
        <ProposalCard detail={detail} onAction={setDialog} />
        <ApprovalFlow steps={detail.flow} version={detail.version} />
      </div>

      <NextDecision detail={detail} />
      <StockProjectionChart projection={detail.projection} />

      {data.isDemo && canAct && <DemoControls show={['conflict']} />}
      <DemoDataToggle />

      {dialog && (
        <ActionDialog
          kind={dialog}
          detail={detail}
          evidenceCount={rows.length}
          onClose={() => setDialog(null)}
          onDone={(updated) => done(dialog, updated)}
          onReload={() => { setDialog(null); void refetch() }}
          onSignOut={signOut}
        />
      )}
    </div>
  )
}
