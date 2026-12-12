import { ClassChips } from '../../shared/components/ClassChips'
import { ChevronDownIcon } from '../../shared/components/icons'
import { SearchField } from '../../shared/components/SearchField'
import { SORT_LABEL } from '../../shared/labels'
import type { MaterialClass } from '../../shared/types/domain'
import { SORTS } from './filters'
import type { MaterialSort } from './types'

interface Props {
  materialClass: MaterialClass | undefined
  onClass: (value: MaterialClass | undefined) => void
  search: string
  onSearch: (value: string) => void
  sort: MaterialSort
  onSort: (value: MaterialSort) => void
  exporting: boolean
  canExport: boolean
  onExport: () => void
}

export function MaterialFilters({ materialClass, onClass, search, onSearch, sort, onSort, exporting, canExport, onExport }: Props) {
  return (
    <div className="mat-filters">
      <ClassChips value={materialClass} onChange={onClass} />

      <SearchField label="Buscar materiales" placeholder="Buscar código o descripción" value={search} onChange={onSearch} />

      <div className="mat-filters__end">
        <label className="select-pill">
          <span>Ordenar:</span>
          <select value={sort} onChange={(event) => onSort(event.target.value as MaterialSort)}>
            {SORTS.map((option) => (
              <option key={option} value={option}>{SORT_LABEL[option]}</option>
            ))}
          </select>
          <ChevronDownIcon size={14} />
        </label>
        <button type="button" className="btn-pill" onClick={onExport} disabled={exporting || !canExport}>
          {exporting ? 'Exportando…' : 'Exportar CSV'}
        </button>
      </div>
    </div>
  )
}
