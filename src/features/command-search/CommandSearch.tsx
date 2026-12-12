import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentProps,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronRightIcon, SearchIcon } from '../../shared/components/icons'
import { formatInteger, pluralize } from '../../shared/formatters'
import { RISK_META } from '../../shared/labels'
import { useSession } from '../auth/session'
import {
  OPEN_COMMAND_SEARCH_EVENT,
  useCommandSearch,
  useCommandSearchShortcut,
  useIsApplePlatform,
  type CommandResultItem,
} from './useCommandSearch'
import './CommandSearch.css'

interface CommandSearchContextValue {
  open: boolean
  setOpen: (next: boolean) => void
  openSearch: () => void
  closeSearch: () => void
}

const CommandSearchContext = createContext<CommandSearchContextValue | null>(null)

/** Proveedor opcional para compartir apertura entre `CommandSearchTrigger` y `CommandSearch`. */
export function CommandSearchProvider({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const openSearch = useCallback(() => setOpen(true), [])
  const closeSearch = useCallback(() => setOpen(false), [])

  const value = useMemo(
    () => ({ open, setOpen, openSearch, closeSearch }),
    [open, openSearch, closeSearch],
  )

  return (
    <CommandSearchContext.Provider value={value}>
      {children}
    </CommandSearchContext.Provider>
  )
}

function ScreenGlyph() {
  return (
    <svg
      width={15}
      height={15}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <path d="M3.5 9.5h17" />
    </svg>
  )
}

function ClearGlyph() {
  return (
    <svg
      width={14}
      height={14}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  )
}

export interface CommandSearchTriggerProps
  extends Omit<ComponentProps<'button'>, 'type'> {
  label?: string
}

/** Botón discreto para abrir el buscador rápido desde la cabecera. */
export function CommandSearchTrigger({
  className,
  label = 'Buscar…',
  onClick,
  ...props
}: CommandSearchTriggerProps) {
  const ctx = useContext(CommandSearchContext)
  const isApple = useIsApplePlatform()
  const shortcut = isApple ? '⌘K' : 'Ctrl K'

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    onClick?.(event)
    if (event.defaultPrevented) return
    if (ctx) {
      ctx.openSearch()
    } else {
      window.dispatchEvent(new CustomEvent(OPEN_COMMAND_SEARCH_EVENT))
    }
  }

  return (
    <button
      type="button"
      className={className ? `cmdk-trigger ${className}` : 'cmdk-trigger'}
      onClick={handleClick}
      aria-keyshortcuts="Control+K Meta+K"
      aria-label={`Buscar materiales o pantallas (${shortcut})`}
      title={`Buscar materiales o pantallas (${shortcut})`}
      {...props}
    >
      <SearchIcon size={14} />
      <span className="cmdk-trigger__label">{label}</span>
      <kbd className="cmdk-trigger__kbd" aria-hidden="true">
        {shortcut}
      </kbd>
    </button>
  )
}

export interface CommandSearchProps {
  open?: boolean
  onOpenChange?: (next: boolean) => void
}

/**
 * Buscador rápido Ctrl+K / Cmd+K para navegar a pantallas y materiales (`/materials/:code`).
 * Solo navega: no ejecuta mutaciones ni calcula recomendaciones.
 */
export function CommandSearch({ open: openProp, onOpenChange }: CommandSearchProps) {
  const ctx = useContext(CommandSearchContext)
  const { session } = useSession()
  const [internalOpen, setInternalOpen] = useState(false)

  const open = openProp ?? ctx?.open ?? internalOpen
  const setOpen = useCallback(
    (next: boolean) => {
      if (openProp === undefined) {
        if (ctx) ctx.setOpen(next)
        else setInternalOpen(next)
      }
      onOpenChange?.(next)
    },
    [openProp, ctx, onOpenChange],
  )

  useCommandSearchShortcut({ open, onOpenChange: setOpen })

  if (!session || !open) return null

  return <CommandSearchDialog onClose={() => setOpen(false)} />
}

function CommandSearchDialog({ onClose }: { onClose: () => void }) {
  const navigatingRef = useRef(false)
  const openerRef = useRef<Element | null>(
    typeof document !== 'undefined' ? document.activeElement : null,
  )
  const dialogRef = useRef<HTMLDialogElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const optionRefs = useRef<Map<string, HTMLLIElement>>(new Map())

  const closeWithoutFocusRestore = useCallback(() => {
    navigatingRef.current = true
    onClose()
  }, [onClose])

  const closeAndRestoreFocus = useCallback(() => {
    navigatingRef.current = false
    onClose()
  }, [onClose])

  const search = useCommandSearch(closeWithoutFocusRestore)
  const navigate = useNavigate()
  const baseId = useId()
  const titleId = `${baseId}-title`
  const listboxId = `${baseId}-listbox`

  const getOptionId = useCallback((uid: string) => `${baseId}-opt-${uid}`, [baseId])

  useLayoutEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    inputRef.current?.focus()

    const opener = openerRef.current
    return () => {
      if (dialog.open && typeof dialog.close === 'function') dialog.close()
      else dialog.removeAttribute('open')
      if (!navigatingRef.current && opener instanceof HTMLElement && opener.isConnected) {
        opener.focus()
      }
    }
  }, [])

  // Mantener visible la opción activa al moverse con ↑↓ / Home / End.
  useEffect(() => {
    if (!search.activeItem) return
    const node = optionRefs.current.get(search.activeItem.uid)
    node?.scrollIntoView?.({ block: 'nearest' })
  }, [search.activeItem])

  function handleDialogKeyDown(event: ReactKeyboardEvent<HTMLDialogElement>) {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      closeAndRestoreFocus()
    }
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault()
        search.moveActive(search.activeIndex + 1)
        break
      case 'ArrowUp':
        event.preventDefault()
        search.moveActive(search.activeIndex - 1)
        break
      case 'Home':
        if (search.flatItems.length > 0) {
          event.preventDefault()
          search.moveActive(0)
        }
        break
      case 'End':
        if (search.flatItems.length > 0) {
          event.preventDefault()
          search.moveActive(search.flatItems.length - 1)
        }
        break
      case 'Enter':
        if (search.activeItem) {
          event.preventDefault()
          search.selectItem(search.activeItem)
        }
        break
      case 'Escape':
        event.preventDefault()
        event.stopPropagation()
        closeAndRestoreFocus()
        break
    }
  }

  const indexByUid = new Map<string, number>()
  search.flatItems.forEach((item, index) => indexByUid.set(item.uid, index))

  const activeDescendant = search.activeItem
    ? getOptionId(search.activeItem.uid)
    : undefined

  const totalCount = search.flatItems.length
  const hasResults = totalCount > 0

  return (
    <dialog
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      data-command-search="true"
      className="cmdk-dialog"
      onCancel={(event) => {
        event.preventDefault()
        closeAndRestoreFocus()
      }}
      onKeyDown={handleDialogKeyDown}
      onClick={(event) => {
        if (event.target === dialogRef.current) closeAndRestoreFocus()
      }}
    >
      <div className="cmdk-surface">
        <h2 id={titleId} className="sr-only">
          Buscador rápido de pantallas y materiales
        </h2>

        <div className="cmdk-head">
          <span className="cmdk-head__icon" aria-hidden="true">
            <SearchIcon size={18} />
          </span>
          <input
            ref={inputRef}
            type="text"
            name="command-search"
            role="combobox"
            className="cmdk-input"
            autoComplete="off"
            spellCheck={false}
            placeholder="Buscar material (MAT-021) o pantalla…"
            aria-label="Buscar materiales o pantallas"
            aria-autocomplete="list"
            aria-expanded={true}
            aria-controls={listboxId}
            aria-activedescendant={activeDescendant}
            value={search.query}
            onChange={(event) => search.setQuery(event.target.value)}
            onKeyDown={handleInputKeyDown}
          />
          {search.query.length > 0 && (
            <button
              type="button"
              className="cmdk-clear"
              aria-label="Limpiar búsqueda"
              onClick={() => {
                search.setQuery('')
                inputRef.current?.focus()
              }}
            >
              <ClearGlyph />
            </button>
          )}
          <button
            type="button"
            className="cmdk-close"
            aria-label="Cerrar buscador"
            onClick={closeAndRestoreFocus}
          >
            Esc
          </button>
        </div>

        <div
          id={listboxId}
          role="listbox"
          aria-label="Resultados de búsqueda"
          aria-busy={search.materialsFetching}
          className="cmdk-list"
        >
          {search.groups.map((group) => {
            const headingId = `${baseId}-group-${group.id}`
            return (
              <div
                key={group.id}
                role="group"
                aria-labelledby={headingId}
                className="cmdk-group"
              >
                <div id={headingId} className="cmdk-group__heading">
                  <span>{group.label}</span>
                  {group.id === 'materials' && search.materialsFetching && (
                    <span className="cmdk-group__status">Actualizando…</span>
                  )}
                </div>
                <ul className="cmdk-options" role="presentation">
                  {group.items.map((item) => {
                    const flatIndex = indexByUid.get(item.uid) ?? -1
                    const isActive = flatIndex === search.activeIndex
                    return (
                      <CommandOptionRow
                        key={item.uid}
                        id={getOptionId(item.uid)}
                        item={item}
                        active={isActive}
                        optionRef={(node) => {
                          if (node) optionRefs.current.set(item.uid, node)
                          else optionRefs.current.delete(item.uid)
                        }}
                        onHover={() => {
                          if (flatIndex >= 0) search.setActiveIndex(flatIndex)
                        }}
                        onSelect={() => search.selectItem(item)}
                      />
                    )
                  })}
                </ul>
              </div>
            )
          })}

          {search.materialsLoading && !hasResults && (
            <div className="cmdk-state" role="status">
              <p className="cmdk-state__title">Buscando materiales…</p>
              <p className="cmdk-state__desc">
                Consultando el catálogo de PrevIA.
              </p>
            </div>
          )}

          {search.materialsError && (
            <div className="cmdk-inline-notice" role="alert">
              <span>No pudimos consultar materiales en este momento.</span>
              <button
                type="button"
                className="cmdk-inline-notice__retry"
                onClick={() => void search.retryMaterials()}
              >
                Reintentar
              </button>
            </div>
          )}

          {!search.materialsLoading && !hasResults && !search.materialsError && (
            <div className="cmdk-state" role="status">
              <p className="cmdk-state__title">
                {search.query.trim()
                  ? `Sin resultados para «${search.query.trim()}»`
                  : 'Sin resultados disponibles'}
              </p>
              <p className="cmdk-state__desc">
                Prueba con un código (MAT-021), una descripción o el nombre de una pantalla.
              </p>
              {search.query.trim() && (
                <button
                  type="button"
                  className="cmdk-state__action"
                  onClick={() => {
                    closeWithoutFocusRestore()
                    navigate(`/materials?q=${encodeURIComponent(search.query.trim())}`)
                  }}
                >
                  Buscar «{search.query.trim()}» en el catálogo
                </button>
              )}
            </div>
          )}
        </div>

        <footer className="cmdk-foot">
          <div className="cmdk-hints" aria-hidden="true">
            <span className="cmdk-hint">
              <kbd>↑</kbd>
              <kbd>↓</kbd>
              <span>Mover</span>
            </span>
            <span className="cmdk-hint">
              <kbd>Home</kbd>
              <kbd>End</kbd>
              <span>Extremos</span>
            </span>
            <span className="cmdk-hint">
              <kbd>Enter</kbd>
              <span>Abrir</span>
            </span>
          </div>
          <div className="cmdk-foot__meta">
            {search.isDemo && <span className="cmdk-foot__demo">Modo demo</span>}
            <span>
              {formatInteger(totalCount)}{' '}
              {pluralize(totalCount, 'resultado', 'resultados')}
            </span>
          </div>
        </footer>
      </div>
    </dialog>
  )
}

interface CommandOptionRowProps {
  id: string
  item: CommandResultItem
  active: boolean
  optionRef: (node: HTMLLIElement | null) => void
  onHover: () => void
  onSelect: () => void
}

function CommandOptionRow({
  id,
  item,
  active,
  optionRef,
  onHover,
  onSelect,
}: CommandOptionRowProps) {
  if (item.kind === 'screen') {
    const { screen } = item
    return (
      <li
        ref={optionRef}
        id={id}
        role="option"
        aria-selected={active}
        className={active ? 'cmdk-item is-active' : 'cmdk-item'}
        onPointerDown={(event) => event.preventDefault()}
        onMouseMove={onHover}
        onClick={onSelect}
      >
        <span className="cmdk-item__lead">
          <span className="cmdk-screen-badge" aria-hidden="true">
            <ScreenGlyph />
          </span>
        </span>
        <span className="cmdk-item__body">
          <span className="cmdk-item__title">{screen.name}</span>
          <span className="cmdk-item__meta">
            <span>{screen.section}</span>
            <span className="cmdk-item__route" translate="no">
              {screen.route}
            </span>
          </span>
        </span>
        <span className="cmdk-item__arrow" aria-hidden="true">
          <ChevronRightIcon size={15} />
        </span>
      </li>
    )
  }

  const { material } = item
  const risk = RISK_META[material.risk]

  return (
    <li
      ref={optionRef}
      id={id}
      role="option"
      aria-selected={active}
      className={active ? 'cmdk-item is-active' : 'cmdk-item'}
      onPointerDown={(event) => event.preventDefault()}
      onMouseMove={onHover}
      onClick={onSelect}
    >
      <span className="cmdk-item__lead">
        <span className="cmdk-code" translate="no">
          {material.code}
        </span>
      </span>
      <span className="cmdk-item__body">
        <span className="cmdk-item__title" title={material.description}>
          {material.description}
        </span>
        <span className="cmdk-item__meta">
          <span>
            Clase {material.materialClass} · {formatInteger(material.stockOnHand)} {material.unit}
          </span>
          <span className={`cmdk-risk cmdk-risk--${material.risk}`}>
            <span aria-hidden="true">{risk.icon}</span> {risk.label}
          </span>
        </span>
      </span>
      <span className="cmdk-item__arrow" aria-hidden="true">
        <ChevronRightIcon size={15} />
      </span>
    </li>
  )
}
