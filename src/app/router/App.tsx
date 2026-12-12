import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LoginPage } from '../../features/auth/LoginPage'
import { RequireSession } from '../../features/auth/RequireSession'
import { DashboardPage } from '../../features/dashboard/DashboardPage'
import { MaintenancePage } from '../../features/maintenance/MaintenancePage'
import { MaterialDetailPage } from '../../features/materials/MaterialDetailPage'
import { MaterialsPage } from '../../features/materials/MaterialsPage'
import { RecommendationDetailPage } from '../../features/recommendations/RecommendationDetailPage'
import { RecommendationsPage } from '../../features/recommendations/RecommendationsPage'
import { ProcurementPage } from '../../features/procurement/ProcurementPage'
import { PurchaseOrderPage } from '../../features/purchase-orders/PurchaseOrderPage'
import { PurchaseOrdersPage } from '../../features/purchase-orders/PurchaseOrdersPage'
import { SuppliersPage } from '../../features/suppliers/SuppliersPage'
import { SimulationPage } from '../../features/simulations/SimulationPage'
import { SimulationsIndex } from '../../features/simulations/SimulationsIndex'
import { NotFoundState } from '../../shared/components/NotFoundState'
import { AppLayout } from '../layout/AppLayout'

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          element={
            <RequireSession>
              <AppLayout />
            </RequireSession>
          }
        >
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/recommendations" element={<RecommendationsPage />} />
          <Route path="/materials" element={<MaterialsPage />} />
          <Route path="/suppliers" element={<SuppliersPage />} />
          <Route path="/maintenance" element={<MaintenancePage />} />
          <Route path="/procurement" element={<ProcurementPage />} />
          <Route path="/assistant" element={<Navigate to="/dashboard?asistente=1" replace />} />
          <Route path="/materials/:code" element={<MaterialDetailPage />} />
          <Route path="/recommendations/:id" element={<RecommendationDetailPage />} />
          <Route path="/simulations" element={<SimulationsIndex />} />
          <Route path="/simulations/:id" element={<SimulationPage />} />
          <Route path="/purchase-orders" element={<PurchaseOrdersPage />} />
          <Route path="/purchase-orders/:id" element={<PurchaseOrderPage />} />
          <Route path="*" element={<NotFoundState />} />
        </Route>
      </Routes>
    </BrowserRouter>
  )
}
