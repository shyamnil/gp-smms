import { ReactNode } from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ToastProvider, Spinner } from './components/ui';
import PublicLayout from './components/PublicLayout';
import AdminLayout from './components/AdminLayout';
import HomePage from './pages/HomePage';
import PublicPortalPage from './pages/PublicPortalPage';
import VerifyPage from './pages/VerifyPage';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import GpProfilePage from './pages/GpProfilePage';
import BudgetsPage from './pages/BudgetsPage';
import ActivitiesPage from './pages/ActivitiesPage';
import ApprovedPlansPage from './pages/ApprovedPlansPage';
import SupplementaryPage from './pages/SupplementaryPage';
import TechnicalPage from './pages/TechnicalPage';
import AdministrativePage from './pages/AdministrativePage';
import ProgressPage from './pages/ProgressPage';
import WorkOrdersPage from './pages/WorkOrdersPage';
import InspectionsPage from './pages/InspectionsPage';
import FundsPage from './pages/FundsPage';
import FinancePage from './pages/FinancePage';
import UsersPage from './pages/UsersPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import { canManageUsers, canSetThresholds, isInspector } from './lib/roles';

function RequireAuth() {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="min-h-screen flex items-center justify-center"><Spinner label="Checking your session…" /></div>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />;
  return <Outlet />;
}

function RoleGate({ children, allow }: { children: ReactNode; allow: (role?: string) => boolean }) {
  const { user } = useAuth();
  if (!allow(user?.role)) return <Navigate to="/admin" replace />;
  return <>{children}</>;
}

const notInspector = (r?: string) => !!r && !isInspector(r);
const allRoles = () => true;

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <ToastProvider>
          <Routes>
            <Route element={<PublicLayout />}>
              <Route path="/" element={<HomePage />} />
              <Route path="/portal" element={<PublicPortalPage />} />
              <Route path="/verify/:id" element={<VerifyPage />} />
            </Route>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/admin" element={<RequireAuth />}>
              <Route element={<AdminLayout />}>
                <Route index element={<DashboardPage />} />
                <Route path="profile" element={<RoleGate allow={notInspector}><GpProfilePage /></RoleGate>} />
                <Route path="budgets" element={<RoleGate allow={notInspector}><BudgetsPage /></RoleGate>} />
                <Route path="activities" element={<RoleGate allow={notInspector}><ActivitiesPage /></RoleGate>} />
                <Route path="approved-plans" element={<RoleGate allow={notInspector}><ApprovedPlansPage /></RoleGate>} />
                <Route path="supplementary" element={<RoleGate allow={notInspector}><SupplementaryPage /></RoleGate>} />
                <Route path="technical" element={<RoleGate allow={notInspector}><TechnicalPage /></RoleGate>} />
                <Route path="administrative" element={<RoleGate allow={notInspector}><AdministrativePage /></RoleGate>} />
                <Route path="progress" element={<RoleGate allow={notInspector}><ProgressPage /></RoleGate>} />
                <Route path="work-orders" element={<RoleGate allow={notInspector}><WorkOrdersPage /></RoleGate>} />
                <Route path="inspections" element={<RoleGate allow={allRoles}><InspectionsPage /></RoleGate>} />
                <Route path="funds" element={<RoleGate allow={notInspector}><FundsPage /></RoleGate>} />
                <Route path="finance" element={<RoleGate allow={notInspector}><FinancePage /></RoleGate>} />
                <Route path="users" element={<RoleGate allow={canManageUsers}><UsersPage /></RoleGate>} />
                <Route path="reports" element={<RoleGate allow={notInspector}><ReportsPage /></RoleGate>} />
                <Route path="settings" element={<RoleGate allow={canSetThresholds}><SettingsPage /></RoleGate>} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </ToastProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
