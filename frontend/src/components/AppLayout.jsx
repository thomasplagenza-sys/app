import React from "react";
import { NavLink, useNavigate } from "react-router-dom";
import { useAuth, hasRole } from "../lib/auth";
import {
  LayoutDashboard,
  FileText,
  Package,
  Users,
  Receipt,
  LogOut,
  FilePlus,
  Hammer,
  ScrollText,
  Info,
  Building2,
} from "lucide-react";
import { useEffect, useState } from "react";
import api from "../lib/api";
import { CompanyLogo } from "./CompanyLogo";
import SubscriptionBanner from "./SubscriptionBanner";

const NavItem = ({ to, icon: Icon, label, testid }) => (
  <NavLink
    to={to}
    end
    data-testid={testid}
    className={({ isActive }) => `sidebar-link ${isActive ? "active" : ""}`}
  >
    <Icon size={18} strokeWidth={1.75} />
    <span>{label}</span>
  </NavLink>
);

export default function AppLayout({ children }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const isAdmin = hasRole(user, "admin");
  const [hasLogo, setHasLogo] = useState(false);

  useEffect(() => {
    let mounted = true;
    api.get("/company").then((r) => { if (mounted) setHasLogo(!!r.data?.logo_path); }).catch(() => {});
    return () => { mounted = false; };
  }, [user?.company_id]);

  const initials = (user?.name || user?.email || "?")
    .split(/\s+/)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="min-h-screen flex bg-[#F9F8F6] app-paper">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-[#E5E0D8] bg-white flex flex-col">
        <div className="px-5 py-6 border-b border-[#E5E0D8]">
          <div className="flex items-center gap-2">
            {hasLogo ? (
              <CompanyLogo hasLogo className="w-9 h-9 rounded-md border border-[#E5E0D8] bg-white shrink-0 p-0.5" />
            ) : (
              <div className="w-9 h-9 rounded-md bg-[#2B4C3B] flex items-center justify-center text-white shrink-0">
                <Hammer size={18} />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="font-heading font-bold text-[#1C1917] leading-none truncate" data-testid="sidebar-company-name" title={user?.company_name || "Remodel Pro"}>
                {user?.company_name || "Remodel Pro"}
              </div>
              <div className="text-xs text-[#57534E] mt-1">Powered by Remodel Pro</div>
            </div>
          </div>
        </div>

        <nav className="px-3 py-4 space-y-1 flex-1">
          <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] px-3 mb-2">
            Workspace
          </div>
          <NavItem to="/" icon={LayoutDashboard} label="Dashboard" testid="nav-dashboard" />
          <NavItem to="/quotes" icon={FileText} label="Quotes" testid="nav-quotes" />
          <NavItem to="/quotes/new" icon={FilePlus} label="New Quote" testid="nav-new-quote" />
          <NavItem to="/invoices" icon={Receipt} label="Invoices" testid="nav-invoices" />

          {isAdmin && (
            <>
              <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] px-3 mt-6 mb-2">
                Admin
              </div>
              <NavItem to="/products" icon={Package} label="Products" testid="nav-products" />
              <NavItem to="/contracts" icon={ScrollText} label="Contracts" testid="nav-contracts" />
              <NavItem to="/users" icon={Users} label="Users" testid="nav-users" />
              <NavItem to="/company" icon={Building2} label="Company" testid="nav-company" />
            </>
          )}

          <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] px-3 mt-6 mb-2">
            Company
          </div>
          <NavItem to="/about" icon={Info} label="About" testid="nav-about" />
        </nav>

        <div className="border-t border-[#E5E0D8] p-3">
          <div className="flex items-center gap-3 px-2 py-2">
            <div className="w-9 h-9 rounded-full bg-[#C07C5B] text-white flex items-center justify-center text-sm font-semibold">
              {initials}
            </div>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-semibold truncate" data-testid="header-user-name">
                {user?.name}
              </div>
              <div className="text-xs text-[#57534E] capitalize">{user?.role?.replace("_", " ")}</div>
            </div>
            <button
              data-testid="logout-button"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
              className="p-2 rounded-md hover:bg-[#F3F0EA] text-[#57534E]"
              title="Sign out"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-x-hidden">
        <SubscriptionBanner />
        <div className="max-w-[1400px] mx-auto px-8 py-8">{children}</div>
      </main>
    </div>
  );
}
