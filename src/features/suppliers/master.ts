/**
 * MAESTRO DE PROVEEDORES DE DEMOSTRACIÓN. Ilustrativo, no proviene de Core.
 * Es la única fuente de nombres de proveedor de la demo: el tablero de compras y las tarjetas de Proveedores
 * tiran de aquí, así que coinciden. Eliminar junto con el modo demo.
 */

export interface MasterSupplier {
  id: string
  name: string
  city: string
}

/** Los diez primeros, en el mismo orden en que los usa el tablero de compras. */
export const MASTER_SUPPLIERS: MasterSupplier[] = [
  { id: 'PRV-001', name: 'Suministros Orinoco', city: 'Villavicencio' },
  { id: 'PRV-002', name: 'Ferretería Industrial del Sur', city: 'Cali' },
  { id: 'PRV-003', name: 'Equipos Magdalena', city: 'Barrancabermeja' },
  { id: 'PRV-004', name: 'Valvulería Andina', city: 'Bucaramanga' },
  { id: 'PRV-005', name: 'Instrumentos SAS', city: 'Medellín' },
  { id: 'PRV-006', name: 'Filtración Industrial', city: 'Cartagena' },
  { id: 'PRV-007', name: 'Rodamientos del Caribe', city: 'Barranquilla' },
  { id: 'PRV-008', name: 'Juntas & Sellos', city: 'Cartagena' },
  { id: 'PRV-009', name: 'Cables del Norte', city: 'Cúcuta' },
  { id: 'PRV-010', name: 'Bombas Andinas S.A.S.', city: 'Bogotá' },
  { id: 'PRV-011', name: 'Tubería y Accesorios del Pacífico', city: 'Buenaventura' },
  { id: 'PRV-012', name: 'Lubricantes Técnicos', city: 'Bogotá' },
  { id: 'PRV-013', name: 'Empaques Industriales del Valle', city: 'Cali' },
  { id: 'PRV-014', name: 'Motores Eléctricos Santander', city: 'Bucaramanga' },
  { id: 'PRV-015', name: 'Instrumentación del Meta', city: 'Villavicencio' },
  { id: 'PRV-016', name: 'Soldaduras y Aleaciones', city: 'Medellín' },
  { id: 'PRV-017', name: 'Compresores del Caribe', city: 'Barranquilla' },
  { id: 'PRV-018', name: 'Seguridad Industrial Andina', city: 'Bogotá' },
]

/** Proveedor del conjunto «Peor caso»: nombre larguísimo. */
export const WORST_SUPPLIER: MasterSupplier = {
  id: 'PRV-900',
  name: 'Corporación Internacional de Suministros Industriales y Servicios de Mantenimiento Petroquímico de Colombia S.A.S. — Sucursal Barrancabermeja',
  city: 'Barrancabermeja',
}

const BY_NAME = new Map([...MASTER_SUPPLIERS, WORST_SUPPLIER].map((supplier) => [supplier.name, supplier]))

export function supplierByName(name: string): MasterSupplier | undefined {
  return BY_NAME.get(name)
}

/** Nombres en el orden del maestro (el tablero de compras los reparte por posición). */
export const MASTER_SUPPLIER_NAMES: string[] = MASTER_SUPPLIERS.slice(0, 10).map((supplier) => supplier.name)
