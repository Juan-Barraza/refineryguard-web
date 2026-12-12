import { DemoDataToggle } from '../recommendations/DemoDataToggle'
import { OrdersBoard } from './OrdersBoard'
import './purchase-orders.css'

/** `/purchase-orders`: solo «Todas las órdenes por hito»; cada tarjeta abre su seguimiento. */
export function PurchaseOrdersPage() {
  return (
    <div className="po">
      <header className="po-hero">
        <p className="po-hero__eyebrow">05 — Seguimiento de compras</p>
        <h1>Órdenes por hito</h1>
        <p className="po-hero__lead">Dónde está cada orden abierta y cuáles van tarde.</p>
      </header>
      <OrdersBoard headingLevel={2} />
      <DemoDataToggle />
    </div>
  )
}
