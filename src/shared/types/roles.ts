export type Role =
  | 'ADMIN'
  | 'ADIN'
  | 'ENGINEERING'
  | 'PROCUREMENT'
  | 'WAREHOUSE'
  | 'MAINTENANCE'
  | 'MANAGER'
  | 'AUDITOR'

/** Roles en el orden en que se muestran, con su nombre corto de área. */
export const ROLES: ReadonlyArray<{ id: Role; area: string }> = [
  { id: 'ADMIN', area: 'Usuarios' },
  { id: 'ADIN', area: 'Planeación' },
  { id: 'ENGINEERING', area: 'Ingeniería' },
  { id: 'PROCUREMENT', area: 'Compras' },
  { id: 'WAREHOUSE', area: 'Bodega' },
  { id: 'MAINTENANCE', area: 'Mantenim.' },
  { id: 'MANAGER', area: 'Gerencia' },
  { id: 'AUDITOR', area: 'Auditoría' },
]
