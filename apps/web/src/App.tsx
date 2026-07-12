import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { SetupPage } from '@/features/setup/SetupPage';
import { AssetDirectoryPage } from '@/features/assets/AssetDirectoryPage';
import { AssetFormPage } from '@/features/assets/AssetFormPage';
import { AllocationPage } from '@/features/allocation/AllocationPage';
import { BookingPage } from '@/features/booking/BookingPage';
import { MaintenanceBoardPage } from '@/features/maintenance/MaintenanceBoardPage';
import { AuditPage } from '@/features/audit/AuditPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { NotificationsPage } from '@/features/notifications/NotificationsPage';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const token = useAuthStore((s) => s.accessToken);
  if (!token) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<DashboardPage />} />
        <Route path="setup" element={<SetupPage />} />
        <Route path="assets" element={<AssetDirectoryPage />} />
        <Route path="assets/new" element={<AssetFormPage mode="create" />} />
        <Route path="assets/:id/edit" element={<AssetFormPage mode="edit" />} />
        <Route path="allocation" element={<AllocationPage />} />
        <Route path="booking" element={<BookingPage />} />
        <Route path="maintenance" element={<MaintenanceBoardPage />} />
        <Route path="audit" element={<AuditPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
