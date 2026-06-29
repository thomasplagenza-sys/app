import React from "react";
import "./App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";

import { AuthProvider, useAuth, hasRole } from "./lib/auth";
import AppLayout from "./components/AppLayout";
import LoginPage from "./pages/LoginPage";
import DashboardPage from "./pages/DashboardPage";
import QuotesListPage from "./pages/QuotesListPage";
import QuoteBuilderPage from "./pages/QuoteBuilderPage";
import QuoteDetailPage from "./pages/QuoteDetailPage";
import ProductsPage from "./pages/ProductsPage";
import UsersPage from "./pages/UsersPage";
import ContractsPage from "./pages/ContractsPage";
import { InvoicesListPage, InvoiceDetailPage } from "./pages/InvoicesPages";
import PublicSignPage from "./pages/PublicSignPage";
import AboutPage from "./pages/AboutPage";
import RegisterCompanyPage from "./pages/RegisterCompanyPage";
import CompanySettingsPage from "./pages/CompanySettingsPage";
import PlatformConsolePage from "./pages/PlatformConsolePage";
import AcceptInvitePage from "./pages/AcceptInvitePage";

function Protected({ children, roles }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-[#57534E]">
        Loading…
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role === "superadmin") return <Navigate to="/platform" replace />;
  if (roles && !hasRole(user, ...roles)) return <Navigate to="/" replace />;
  return <AppLayout>{children}</AppLayout>;
}

function SuperadminProtected({ children }) {
  const { user, loading } = useAuth();
  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-[#57534E]">Loading…</div>;
  }
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== "superadmin") return <Navigate to="/" replace />;
  return children;
}

function App() {
  return (
    <div className="App">
      <BrowserRouter>
        <AuthProvider>
          <Toaster position="top-right" richColors />
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<Navigate to="/login" replace />} />
            <Route path="/accept-invite/:token" element={<AcceptInvitePage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/sign/:token" element={<PublicSignPage />} />
            <Route path="/platform" element={<SuperadminProtected><PlatformConsolePage /></SuperadminProtected>} />
            <Route path="/" element={<Protected><DashboardPage /></Protected>} />
            <Route path="/quotes" element={<Protected><QuotesListPage /></Protected>} />
            <Route path="/quotes/new" element={<Protected><QuoteBuilderPage /></Protected>} />
            <Route path="/quotes/:id" element={<Protected><QuoteDetailPage /></Protected>} />
            <Route path="/quotes/:id/edit" element={<Protected><QuoteBuilderPage /></Protected>} />
            <Route path="/invoices" element={<Protected><InvoicesListPage /></Protected>} />
            <Route path="/invoices/:id" element={<Protected><InvoiceDetailPage /></Protected>} />
            <Route path="/products" element={<Protected roles={["admin"]}><ProductsPage /></Protected>} />
            <Route path="/contracts" element={<Protected roles={["admin"]}><ContractsPage /></Protected>} />
            <Route path="/users" element={<Protected roles={["admin"]}><UsersPage /></Protected>} />
            <Route path="/company" element={<Protected roles={["admin"]}><CompanySettingsPage /></Protected>} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
    </div>
  );
}

export default App;
