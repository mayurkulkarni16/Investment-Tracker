import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import Sidebar from './components/Sidebar';
import TopBar from './components/TopBar';
import ErrorBoundary from './components/ErrorBoundary';
import { LogoMark } from './components/Logo';
import { PageSkeleton } from './components/ui';
import LoginPage from './pages/LoginPage';
import SignupPage from './pages/SignupPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import { ConfirmProvider } from './components/ConfirmProvider';
import { AuthProvider } from './context/AuthProvider';
import { useAuth } from './context/AuthContext';
import { useKeyboardShortcuts } from './utils/shortcuts';
import { useModalKeyboard } from './utils/useModalKeyboard';
import './index.css';

// Each page is a separate chunk, loaded when first visited.
const DashboardPage = lazy(() => import('./pages/DashboardPage'));
const MutualFundsPage = lazy(() => import('./pages/MutualFundsPage'));
const CorporateBondsPage = lazy(() => import('./pages/CorporateBondsPage'));
const FixedDepositsPage = lazy(() => import('./pages/FixedDepositsPage'));
const ProvidentFundPage = lazy(() => import('./pages/ProvidentFundPage'));
const StocksPage = lazy(() => import('./pages/StocksPage'));
const HomeLoansPage = lazy(() => import('./pages/HomeLoansPage'));
const PersonalLoansPage = lazy(() => import('./pages/PersonalLoansPage'));
const OverdraftsPage = lazy(() => import('./pages/OverdraftsPage'));
const ProjectionsPage = lazy(() => import('./pages/ProjectionsPage'));
const NPSPage = lazy(() => import('./pages/NPSPage'));
const AlternateInvestmentsPage = lazy(() => import('./pages/AlternateInvestmentsPage'));
const CreditCardsPage = lazy(() => import('./pages/CreditCardsPage'));
const GoalsPage = lazy(() => import('./pages/GoalsPage'));
const NetWorthPage = lazy(() => import('./pages/NetWorthPage'));
const TaxCenterPage = lazy(() => import('./pages/TaxCenterPage'));
const SettingsPage = lazy(() => import('./pages/SettingsPage'));
const CashflowPage = lazy(() => import('./pages/CashflowPage'));
const InsightsPage = lazy(() => import('./pages/InsightsPage'));
const LedgerPage = lazy(() => import('./pages/LedgerPage'));
const AccountsPage = lazy(() => import('./pages/AccountsPage'));
const BudgetsPage = lazy(() => import('./pages/BudgetsPage'));
const InsurancePage = lazy(() => import('./pages/InsurancePage'));
const GoldPage = lazy(() => import('./pages/GoldPage'));
const RealEstatePage = lazy(() => import('./pages/RealEstatePage'));
const FamilyPage = lazy(() => import('./pages/FamilyPage'));
const MemberIncomePage = lazy(() => import('./pages/MemberIncomePage'));
const FirePlannerPage = lazy(() => import('./pages/FirePlannerPage'));
const DocumentsPage = lazy(() => import('./pages/DocumentsPage'));

function AppShell() {
  useKeyboardShortcuts();
  useModalKeyboard();
  const { isViewOnly, setViewAsUser, viewAsUserId, user } = useAuth();
  const { pathname } = useLocation();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebar_collapsed') === '1');
  const [mobileOpen, setMobileOpen] = useState(false);
  const toggleCollapsed = useCallback(() => setCollapsed(c => !c), []);
  useEffect(() => {
    localStorage.setItem('sidebar_collapsed', collapsed ? '1' : '0');
  }, [collapsed]);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  return (
    <>
      {isViewOnly && (
        <div className="view-only-banner">
          <span>You are viewing another user's data (read-only mode)</span>
          <button onClick={() => setViewAsUser(null)}>Exit View Mode</button>
        </div>
      )}
      <div className={`app${isViewOnly ? ' view-only' : ''}${collapsed ? ' sidebar-collapsed' : ''}`}>
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onCloseMobile={closeMobile} onToggleCollapsed={toggleCollapsed} />
      <div className="main-area">
      <TopBar onOpenMenu={() => setMobileOpen(true)} />
      <main className="main-content">
        {/* Remount the page when the viewed user changes, so it reloads from scratch instead of showing the previous user's state. */}
        <ErrorBoundary key={`${pathname}:${viewAsUserId ?? ''}`}>
        <Suspense fallback={<PageSkeleton />}>
        <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/mutual-funds" element={<MutualFundsPage />} />
            <Route path="/corporate-bonds" element={<CorporateBondsPage />} />
            <Route path="/fixed-deposits" element={<FixedDepositsPage />} />
            <Route path="/stocks" element={<StocksPage />} />
            <Route path="/home-loans" element={<HomeLoansPage />} />
            <Route path="/personal-loans" element={<PersonalLoansPage />} />
            <Route path="/overdrafts" element={<OverdraftsPage />} />
            <Route path="/provident-fund" element={<ProvidentFundPage />} />
            <Route path="/nps" element={<NPSPage />} />
            <Route path="/alternate-investments" element={<AlternateInvestmentsPage />} />
            <Route path="/vehicle-rentals" element={<Navigate to="/alternate-investments" replace />} />
            <Route path="/credit-cards" element={<CreditCardsPage />} />
            <Route path="/goals" element={<GoalsPage />} />
            <Route path="/net-worth" element={<NetWorthPage />} />
            <Route path="/tax-center" element={<TaxCenterPage />} />
            <Route path="/projections" element={<ProjectionsPage />} />
            <Route path="/cashflow" element={<CashflowPage />} />
            <Route path="/ledger" element={<LedgerPage key={viewAsUserId || user?.id} />} />
            <Route path="/accounts" element={<AccountsPage />} />
            <Route path="/budgets" element={<BudgetsPage />} />
            <Route path="/insurance" element={<InsurancePage />} />
            <Route path="/gold" element={<GoldPage />} />
            <Route path="/real-estate" element={<RealEstatePage />} />
            <Route path="/family" element={<FamilyPage />} />
            <Route path="/family/:profileId/income" element={<MemberIncomePage />} />
            <Route path="/fire" element={<FirePlannerPage />} />
            <Route path="/documents" element={<DocumentsPage />} />
            <Route path="/insights" element={<InsightsPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
      </div>
    </div>
    </>
  );
}

function AuthRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/reset-password" element={<ResetPasswordPage />} />
      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

function AppRouter() {
  const { user, loading, sessionError, retrySession, logout } = useAuth();

  if (loading) {
    return (
      <div className="app-splash" role="status" aria-label="Loading FinBoard">
        <LogoMark size={44} />
        <span className="spinner" aria-hidden="true" />
      </div>
    );
  }

  // Signed in, but the server couldn't be reached to confirm it: keep the
  // session and offer a retry rather than signing the user out.
  if (!user && sessionError) {
    return (
      <div className="app-splash" role="alert">
        <LogoMark size={44} />
        <div className="text-center" style={{ maxWidth: 360, padding: '0 16px' }}>
          <h2 className="text-lg fw-semibold mb-2">Can't reach FinBoard right now</h2>
          <p className="text-muted text-sm">{sessionError}</p>
          <p className="text-muted text-sm">You're still signed in. Try again in a moment.</p>
        </div>
        <div className="flex gap-2">
          <button type="button" className="btn btn-primary" onClick={retrySession}>Try again</button>
          <button type="button" className="btn btn-outline" onClick={logout}>Sign out</button>
        </div>
      </div>
    );
  }

  return user ? <AppShell /> : <AuthRoutes />;
}

export default function App() {
  return (
    <AuthProvider>
    <ConfirmProvider>
    <BrowserRouter>
      <AppRouter />
    </BrowserRouter>
    </ConfirmProvider>
    </AuthProvider>
  );
}
