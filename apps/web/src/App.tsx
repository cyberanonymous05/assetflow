import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuthStore } from '@/stores/auth';
import { AppLayout } from '@/components/layout/AppLayout';
import { LoginPage } from '@/features/auth/LoginPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { MasterListPage } from '@/features/masters/MasterListPage';
import { UsersPage } from '@/features/masters/UsersPage';
import { UserGroupsPage } from '@/features/masters/UserGroupsPage';
import { HierarchyMasterPage } from '@/features/masters/HierarchyMasterPage';
import { AssetRegisterPage } from '@/features/assets/AssetRegisterPage';
import { AssetFormPage } from '@/features/assets/AssetFormPage';
import { AssetModifyListPage } from '@/features/assets/AssetModifyListPage';
import { PrintLabelsPage } from '@/features/assets/PrintLabelsPage';
import { ImageUploadPage } from '@/features/assets/ImageUploadPage';
import { MovementPage } from '@/features/assets/MovementPage';
import { CheckInOutPage } from '@/features/assets/CheckInOutPage';
import { DisposalPage } from '@/features/assets/DisposalPage';
import { ImportWizardPage } from '@/features/assets/ImportWizardPage';
import { ApprovalsPage } from '@/features/approvals/ApprovalsPage';
import { ReportsPage } from '@/features/reports/ReportsPage';
import { ReportBuilderPage } from '@/features/reports/ReportBuilderPage';
import { MaintenancePage } from '@/features/maintenance/MaintenancePage';
import { ScanPage } from '@/features/scan/ScanPage';
import { AnalyticsPage } from '@/features/analytics/AnalyticsPage';
import { MapPage } from '@/features/map/MapPage';
import { SettingsPage } from '@/features/settings/SettingsPage';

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
        <Route path="masters/users" element={<UsersPage />} />
        <Route path="masters/user-groups" element={<UserGroupsPage />} />
        <Route path="masters/categories" element={<HierarchyMasterPage kind="category" />} />
        <Route path="masters/locations" element={<HierarchyMasterPage kind="location" />} />
        <Route path="masters/:entity" element={<MasterListPage />} />
        <Route path="assets" element={<AssetRegisterPage />} />
        <Route path="assets/new" element={<AssetFormPage mode="create" />} />
        <Route path="assets/:id/edit" element={<AssetFormPage mode="edit" />} />
        <Route path="assets/modify" element={<AssetModifyListPage />} />
        <Route path="assets/labels" element={<PrintLabelsPage />} />
        <Route path="assets/images" element={<ImageUploadPage />} />
        <Route path="assets/movement" element={<MovementPage />} />
        <Route path="assets/checkinout" element={<CheckInOutPage />} />
        <Route path="assets/disposal" element={<DisposalPage />} />
        <Route path="assets/import" element={<ImportWizardPage />} />
        <Route path="approvals" element={<ApprovalsPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="reports/builder" element={<ReportBuilderPage />} />
        <Route path="maintenance" element={<MaintenancePage />} />
        <Route path="scan" element={<ScanPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="map" element={<MapPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
