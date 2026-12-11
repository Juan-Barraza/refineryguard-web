import { NavLink, Outlet } from 'react-router-dom'

const links = [['/dashboard', 'Inicio'], ['/recommendations', 'Recomendaciones'], ['/materials', 'Materiales'], ['/simulations', 'Simulaciones'], ['/purchase-orders', 'Órdenes'], ['/suppliers', 'Proveedores'], ['/maintenance', 'Mantenimiento'], ['/procurement', 'Abastecimiento'], ['/assistant', 'Asistente']]

export function AppLayout() {
  return <div className="shell"><aside><a className="brand" href="/dashboard">Abastecimiento</a><nav>{links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}</nav><NavLink to="/login">Login demo</NavLink></aside><div className="content"><header>Panel de operaciones</header><section><Outlet /></section></div></div>
}
