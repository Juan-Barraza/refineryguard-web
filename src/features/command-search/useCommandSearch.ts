import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import { useNavigate } from 'react-router-dom'
import { canVisit, useSession } from '../auth/session'
import { useMaterials } from '../materials/hooks'
import type { MaterialListItem } from '../materials/types'
import { APP_SCREENS, filterScreens, type ScreenItem } from './screens'

export const OPEN_COMMAND_SEARCH_EVENT = 'previa:command-search-open'
export const TOGGLE_COMMAND_SEARCH_EVENT = 'previa:command-search-toggle'

const MATERIAL_CODE_HINT_RE = /^(?:mat[-\s]?\d|\d)/i
const DEBOUNCE_MS = 180
const INITIAL_MATERIALS_LIMIT = 6
const SEARCH_MATERIALS_LIMIT = 8

const EMPTY_SUBSCRIPTION = () => () => {}

export function useIsApplePlatform(): boolean {
  return useSyncExternalStore(
    EMPTY_SUBSCRIPTION,
    () =>
      typeof navigator !== 'undefined' &&
      /mac|iphone|ipad|ipod/i.test(navigator.userAgent),
    () => false,
  )
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  return (
    target.closest(
      'input, textarea, select, [contenteditable]:not([contenteditable="false"])',
    ) !== null
  )
}

function hasOtherOpenModalDialog(): boolean {
  if (typeof document === 'undefined') return false
  return document.querySelector('dialog[open]:not([data-command-search])') !== null
}

export type CommandResultItem =
  | {
      kind: 'screen'
      uid: string
      route: string
      screen: ScreenItem
    }
  | {
      kind: 'material'
      uid: string
      route: string
      material: MaterialListItem
    }

export interface CommandGroupData {
  id: 'screens' | 'materials'
  label: string
  items: CommandResultItem[]
}

export interface UseCommandSearchGlobalOptions {
  open: boolean
  onOpenChange: (next: boolean) => void
}

/** Atajo global Ctrl+K / Cmd+K y puente de eventos para abrir/cerrar el buscador. */
export function useCommandSearchShortcut({
  open,
  onOpenChange,
}: UseCommandSearchGlobalOptions) {
  const { session } = useSession()

  const openPalette = useCallback(() => {
    if (!session) return
    onOpenChange(true)
  }, [onOpenChange, session])

  const closePalette = useCallback(() => {
    onOpenChange(false)
  }, [onOpenChange])

  const togglePalette = useCallback(() => {
    if (!session) return
    if (open) {
      onOpenChange(false)
    } else if (!hasOtherOpenModalDialog()) {
      onOpenChange(true)
    }
  }, [open, onOpenChange, session])

  useEffect(() => {
    if (!session) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.defaultPrevented) return
      if (event.key.toLowerCase() !== 'k') return
      if ((!event.metaKey && !event.ctrlKey) || event.shiftKey || event.altKey) return
      if (!open && (isEditableTarget(event.target) || hasOtherOpenModalDialog())) return
      event.preventDefault()
      togglePalette()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, session, togglePalette])

  useEffect(() => {
    function onOpenEvent() {
      openPalette()
    }
    function onToggleEvent() {
      togglePalette()
    }
    window.addEventListener(OPEN_COMMAND_SEARCH_EVENT, onOpenEvent)
    window.addEventListener(TOGGLE_COMMAND_SEARCH_EVENT, onToggleEvent)
    return () => {
      window.removeEventListener(OPEN_COMMAND_SEARCH_EVENT, onOpenEvent)
      window.removeEventListener(TOGGLE_COMMAND_SEARCH_EVENT, onToggleEvent)
    }
  }, [openPalette, togglePalette])

  return { openPalette, closePalette, togglePalette }
}

/** Estado de búsqueda, filtrado por rol y navegación para el diálogo abierto. */
export function useCommandSearch(onNavigateClose: () => void) {
  const navigate = useNavigate()
  const { session } = useSession()
  const [query, setQuery] = useState('')
  const [debouncedTerm, setDebouncedTerm] = useState<string | undefined>(undefined)
  const [activeIndex, setActiveIndex] = useState(0)

  const trimmedQuery = query.trim()

  useEffect(() => {
    if (!trimmedQuery) {
      setDebouncedTerm(undefined)
      return
    }
    const timer = window.setTimeout(() => {
      setDebouncedTerm(trimmedQuery)
    }, DEBOUNCE_MS)
    return () => window.clearTimeout(timer)
  }, [trimmedQuery])

  const materialsQuery = useMaterials(
    {
      q: debouncedTerm,
      sort: 'risk',
      page: 1,
      pageSize: debouncedTerm ? SEARCH_MATERIALS_LIMIT : INITIAL_MATERIALS_LIMIT,
    },
    { enabled: Boolean(session) },
  )

  const screens = useMemo(
    () => filterScreens(APP_SCREENS.filter(screen=>canVisit(session,screen.route)), trimmedQuery, session?.role),
    [trimmedQuery, session],
  )

  const materials = useMemo(
    () => (session ? materialsQuery.data?.data.items ?? [] : []),
    [materialsQuery.data, session],
  )

  const groups = useMemo<CommandGroupData[]>(() => {
    const screenGroup: CommandGroupData = {
      id: 'screens',
      label: 'Pantallas',
      items: screens.map((screen) => ({
        kind: 'screen',
        uid: screen.id,
        route: screen.route,
        screen,
      })),
    }

    const materialGroup: CommandGroupData = {
      id: 'materials',
      label: trimmedQuery ? 'Materiales' : 'Materiales prioritarios',
      items: materials.map((material) => ({
        kind: 'material',
        uid: `material-${material.code}`,
        route: `/materials/${encodeURIComponent(material.code)}`,
        material,
      })),
    }

    const preferMaterialsFirst =
      Boolean(trimmedQuery) &&
      (MATERIAL_CODE_HINT_RE.test(trimmedQuery) || screenGroup.items.length === 0)

    const ordered = preferMaterialsFirst
      ? [materialGroup, screenGroup]
      : [screenGroup, materialGroup]

    return ordered.filter((group) => group.items.length > 0)
  }, [screens, materials, trimmedQuery])

  const flatItems = useMemo(
    () => groups.flatMap((group) => group.items),
    [groups],
  )

  const clampedActiveIndex =
    flatItems.length === 0 ? -1 : Math.min(activeIndex, flatItems.length - 1)

  const activeItem =
    clampedActiveIndex >= 0 ? flatItems[clampedActiveIndex] ?? null : null

  const updateQuery = useCallback((nextQuery: string) => {
    setQuery(nextQuery)
    setActiveIndex(0)
  }, [])

  const selectItem = useCallback(
    (item: CommandResultItem) => {
      onNavigateClose()
      navigate(item.route)
    },
    [onNavigateClose, navigate],
  )

  const moveActive = useCallback(
    (nextIndex: number) => {
      if (flatItems.length === 0) return
      setActiveIndex(Math.max(0, Math.min(flatItems.length - 1, nextIndex)))
    },
    [flatItems.length],
  )

  const isTypingDebounce = Boolean(trimmedQuery) && trimmedQuery !== (debouncedTerm ?? '')

  return {
    query,
    setQuery: updateQuery,
    groups,
    flatItems,
    activeIndex: clampedActiveIndex,
    setActiveIndex,
    activeItem,
    moveActive,
    selectItem,
    isDemo: Boolean(materialsQuery.data?.isDemo),
    materialsLoading: (materialsQuery.isPending || isTypingDebounce) && !materialsQuery.data,
    materialsFetching: materialsQuery.isFetching || isTypingDebounce,
    materialsError: materialsQuery.isError && !materialsQuery.data,
    retryMaterials: materialsQuery.refetch,
  }
}
