import './Skeleton.css'

/** Bloque de carga: forma el esqueleto de la pantalla; nunca un spinner infinito. */
export function Skeleton({ width, height = 16, radius = 8 }: { width?: number | string; height?: number | string; radius?: number }) {
  return <span className="skeleton" aria-hidden="true" style={{ width: width ?? '100%', height, borderRadius: radius }} />
}
