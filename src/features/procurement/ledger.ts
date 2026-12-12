import type { DocumentKind, MovementType } from './types'

/**
 * LIBRO DE AJUSTES DEMO. Solo modo demo; no existe en Core. Guarda lo que Bodega registra desde la pantalla de
 * Abastecimiento para que el resto de las pantallas demo lo reflejen: Materiales suma su efecto al stock y al tránsito,
 * el tablero de compras quita las órdenes que una recepción cerró. No importa nada de otras carpetas para que
 * Materiales y Compras puedan leerlo sin ciclos. Eliminar junto con el modo demo.
 */

export interface LedgerEntry {
  id: string
  at: string
  type: MovementType
  materialCode: string
  description: string
  unit: string
  /** Con signo. */
  quantity: number
  /** Stock físico del material justo después del movimiento. */
  balanceAfter: number
  /** Cuánto baja el tránsito (≤ 0). Solo si la orden recibida es la que explica el tránsito del material. */
  transitDelta: number
  document: { kind: DocumentKind; ref: string; partial: boolean }
  /** Orden de compra que esta recepción cierra, si cierra alguna. */
  closesOrder: string | null
  recordedBy: string
  note: string
  evidence: { name: string; size: number } | null
}

let entries: LedgerEntry[] = []
let counter = 0

export const ledger = {
  reset() {
    entries = []
    counter = 0
  },

  /** Más reciente primero. */
  all(): LedgerEntry[] {
    return [...entries].reverse()
  },

  nextId(): string {
    counter += 1
    return `MOV-D${String(counter).padStart(4, '0')}`
  },

  count(): number {
    return entries.length
  },

  add(entry: LedgerEntry) {
    entries = [...entries, entry]
  },

  remove(id: string): LedgerEntry | undefined {
    const found = entries.find((entry) => entry.id === id)
    entries = entries.filter((entry) => entry.id !== id)
    return found
  },

  /** Efecto acumulado sobre un material: lo que se suma al stock físico y al tránsito del catálogo. */
  deltaFor(code: string): { stock: number; transit: number } {
    let stock = 0
    let transit = 0
    for (const entry of entries) {
      if (entry.materialCode !== code) continue
      stock += entry.quantity
      transit += entry.transitDelta
    }
    return { stock, transit }
  },

  /** Órdenes de compra cerradas por una recepción: salen del tablero. */
  closedOrders(): Set<string> {
    return new Set(entries.map((entry) => entry.closesOrder).filter((id): id is string => id !== null))
  },

  /** Lo ya recibido de una orden desde la pantalla (para saber si una recepción la completa). */
  receivedFor(orderId: string): number {
    return entries
      .filter((entry) => entry.type === 'RECEIPT' && entry.document.kind === 'PO' && entry.document.ref === orderId)
      .reduce((sum, entry) => sum + entry.quantity, 0)
  },
}
