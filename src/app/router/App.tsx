import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { AppLayout } from '../layout/AppLayout'

const sections = ['dashboard', 'recommendations', 'materials', 'simulations', 'purchase-orders', 'suppliers', 'maintenance', 'procurement', 'assistant']

export function App() {
  return <BrowserRouter><Routes>
    <Route path="/login" element={<main className="login"><h1>Acceso</h1><p>Inicio de sesión delegado al BFF / Keycloak.</p><button disabled>Continuar (demo pendiente)</button></main>} />
    <Route element={<AppLayout />}>
      {sections.map((section) => <Route key={section} path={`/${section}`} element={<main><h1>{section.replace('-', ' ')}</h1><p>Vista inicial pendiente de integración con el contrato Core.</p></main>} />)}
      <Route path="/materials/:code" element={<main><h1>Detalle de material</h1><p>Vista inicial pendiente del contrato Core.</p></main>} />
      <Route path="/recommendations/:id" element={<main><h1>Detalle de recomendación</h1><p>Vista inicial pendiente del contrato Core.</p></main>} />
      <Route path="/simulations/:id" element={<main><h1>Simulación</h1><p>Vista inicial pendiente del contrato Core.</p></main>} />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Route>
  </Routes></BrowserRouter>
}
