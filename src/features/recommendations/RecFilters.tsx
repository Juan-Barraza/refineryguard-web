import { ClassChips } from '../../shared/components/ClassChips'
import { ChevronDownIcon } from '../../shared/components/icons'
import { OFFLINE_TITLE } from '../../shared/components/OfflineNote'
import { SearchField } from '../../shared/components/SearchField'
import { useOnlineStatus } from '../../shared/hooks/useOnlineStatus'
import { RISK_FILTERS } from './filters'
import type { MaterialClass } from '../../shared/types/domain'

interface Props {
  materialClass: MaterialClass | undefined
  onClass: (value: MaterialClass | undefined) => void
  search: string
  onSearch: (value: string) => void
  risk: string
  onRisk: (value: string) => void
  analysisRunning: boolean
  onRunAnalysis: () => void
}

export function RecFilters({ materialClass, onClass, search, onSearch, risk, onRisk, analysisRunning, onRunAnalysis }: Props) {
  const online = useOnlineStatus()
  return (
    <div className="rec-filters">
      <ClassChips value={materialClass} onChange={onClass} />

      <SearchField label="Buscar recomendaciones" placeholder="Buscar código, descripción o responsable" value={search} onChange={onSearch} />

      <div className="rec-filters__group rec-filters__group--end">
        <label className="risk-select">
          <span>Riesgo:</span>
          <select value={risk} onChange={(event) => onRisk(event.target.value)}>
            {RISK_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
          <ChevronDownIcon size={14} />
        </label>
        <button type="button" className="btn-primary" onClick={onRunAnalysis} disabled={analysisRunning || !online} title={online ? undefined : OFFLINE_TITLE}>
          Ejecutar análisis
        </button>
      </div>
    </div>
  )
}
