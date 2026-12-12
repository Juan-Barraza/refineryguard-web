import { SearchIcon } from './icons'

interface Props {
  value: string
  onChange: (value: string) => void
  /** Nombre accesible del campo (visible solo para lectores de pantalla). */
  label: string
  placeholder: string
}

export function SearchField({ value, onChange, label, placeholder }: Props) {
  return (
    <label className="rec-search">
      <span className="sr-only">{label}</span>
      <SearchIcon size={18} />
      <input
        type="search"
        name="q"
        spellCheck={false}
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        autoComplete="off"
      />
    </label>
  )
}
