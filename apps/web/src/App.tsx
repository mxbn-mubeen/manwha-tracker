import { Suspense, lazy, type ComponentType } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';

const lazyNamed = <T extends Record<string, ComponentType<any>>, K extends keyof T>(
  loader: () => Promise<T>,
  name: K,
) => lazy(() => loader().then((m) => ({ default: m[name] })));

const DashboardPage = lazyNamed(() => import('./features/dashboard/Dashboard'), 'DashboardPage');
const LibraryPage = lazyNamed(() => import('./features/manhwa/Library'), 'LibraryPage');
const AddManhwaPage = lazyNamed(() => import('./features/manhwa/AddManhwa'), 'AddManhwaPage');
const ManhwaDetailPage = lazyNamed(() => import('./features/manhwa-detail/ManhwaDetail'), 'ManhwaDetailPage');
const StatsPage = lazyNamed(() => import('./features/stats/StatsPage'), 'StatsPage');
const SettingsPage = lazyNamed(() => import('./features/settings/Settings'), 'SettingsPage');
const SourcesPage = lazyNamed(() => import('./features/sources/SourcesPage'), 'SourcesPage');
const ResetPasswordPage = lazyNamed(() => import('./features/auth/ResetPasswordPage'), 'ResetPasswordPage');

function PageLoader() {
  return (
    <div className="flex h-[60vh] items-center justify-center">
      <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-amber-500" />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter
      future={{
        v7_startTransition: true,
        v7_relativeSplatPath: true,
      }}
    >
      <ErrorBoundary>
        <AppShell>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              <Route path="/" element={<Navigate to="/dashboard" replace />} />
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/library" element={<LibraryPage />} />
              <Route
                path="/add"
                element={
                  <ProtectedRoute requireAdmin>
                    <AddManhwaPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sources"
                element={
                  <ProtectedRoute requireAdmin>
                    <SourcesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/stats"
                element={
                  <ProtectedRoute>
                    <StatsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/manhwa/:id" element={<ManhwaDetailPage />} />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute requireAdmin>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </Suspense>
        </AppShell>
      </ErrorBoundary>
    </BrowserRouter>
  );
}
