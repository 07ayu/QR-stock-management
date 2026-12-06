import { lazy, Suspense } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppLayout } from './components/layout/AppLayout';
import { ErrorBoundary } from './components/ui/ErrorBoundary';
import { LoadingState } from './components/ui/FeedbackStates';
import { ProtectedRoute } from './components/auth/ProtectedRoute';
import { RoleGuard } from './components/auth/RoleGuard';

const DashboardPage = lazy(() =>
  import('./pages/Dashboard/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const UsersPage = lazy(() =>
  import('./pages/Users/UsersPage').then((m) => ({ default: m.UsersPage })),
);
const InventoryPage = lazy(() =>
  import('./pages/Inventory/InventoryPage').then((m) => ({ default: m.InventoryPage })),
);
const SalesPage = lazy(() =>
  import('./pages/Sales/SalesPage').then((m) => ({ default: m.SalesPage })),
);
const InvoicesPage = lazy(() =>
  import('./pages/Invoices/InvoicesPage').then((m) => ({ default: m.InvoicesPage })),
);
const LoginPage = lazy(() =>
  import('./pages/Login/LoginPage').then((m) => ({ default: m.LoginPage })),
);

function PageSuspense({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[50vh] flex items-center justify-center">
          <LoadingState message="Loading module..." />
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <PageSuspense>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/"
              element={
                <ProtectedRoute>
                  <AppLayout />
                </ProtectedRoute>
              }
            >
              <Route index element={<DashboardPage />} />
              <Route
                path="products"
                element={
                  <RoleGuard allowedRoles={['OWNER', 'admin']}>
                    <Navigate to="/inventory?tab=products" replace />
                  </RoleGuard>
                }
              />
              <Route
                path="categories"
                element={
                  <RoleGuard allowedRoles={['OWNER', 'admin']}>
                    <Navigate to="/inventory?tab=products" replace />
                  </RoleGuard>
                }
              />
              <Route
                path="users"
                element={
                  <RoleGuard allowedRoles={['OWNER', 'admin']}>
                    <UsersPage />
                  </RoleGuard>
                }
              />
              <Route path="inventory" element={<InventoryPage />} />
              <Route
                path="transfers"
                element={
                  <RoleGuard allowedRoles={['OWNER', 'admin']}>
                    <Navigate to="/inventory?tab=transfers" replace />
                  </RoleGuard>
                }
              />
              <Route path="sales" element={<SalesPage />} />
              <Route path="invoices" element={<InvoicesPage />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </PageSuspense>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
