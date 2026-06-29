import React, { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import {
  Building2,
  Mail,
  Users,
  FileText,
  CheckCircle2,
  PauseCircle,
  Clock,
  Trash2,
  Send,
  Copy,
  Ban,
  LogOut,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";

const TIERS = ["trial", "starter", "pro", "enterprise"];

const fmtDate = (iso) => {
  if (!iso) return "—";
  try {
    return new Date(iso).toLocaleDateString();
  } catch {
    return iso;
  }
};

const daysFromNow = (iso) => {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  return Math.ceil(ms / (1000 * 60 * 60 * 24));
};

const TierBadge = ({ tier }) => {
  const palette = {
    trial: ["#FFF1E5", "#B45309"],
    starter: ["#E5EEF7", "#1E4A7B"],
    pro: ["#E8F0E0", "#3F6212"],
    enterprise: ["#F3F0EA", "#2B4C3B"],
  }[tier] || ["#F3F0EA", "#57534E"];
  return (
    <span
      className="inline-block px-2 py-0.5 rounded-md text-xs font-bold capitalize"
      style={{ backgroundColor: palette[0], color: palette[1] }}
    >
      {tier}
    </span>
  );
};

const StatusBadge = ({ status, expires }) => {
  const expired = expires && new Date(expires) < new Date();
  if (status === "suspended") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-[#FDECEC] text-[#991B1B]">
        <PauseCircle size={12} /> Suspended
      </span>
    );
  }
  if (expired) {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-[#FFF1E5] text-[#B45309]">
        <Clock size={12} /> Expired
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-[#E8F0E0] text-[#3F6212]">
      <CheckCircle2 size={12} /> Active
    </span>
  );
};

export default function PlatformConsolePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [companies, setCompanies] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [loading, setLoading] = useState(true);

  const [invEmail, setInvEmail] = useState("");
  const [invHint, setInvHint] = useState("");
  const [invTier, setInvTier] = useState("trial");
  const [invDays, setInvDays] = useState(14);
  const [creatingInv, setCreatingInv] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [s, c, i] = await Promise.all([
        api.get("/platform/stats"),
        api.get("/platform/companies"),
        api.get("/platform/invitations"),
      ]);
      setStats(s.data);
      setCompanies(c.data);
      setInvitations(i.data);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const updateCompany = async (id, patch) => {
    try {
      await api.patch(`/platform/companies/${id}`, patch);
      toast.success("Company updated");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const deleteCompany = async (c) => {
    if (!confirm(`Permanently delete "${c.name}" and ALL its users, products, quotes, and invoices? This cannot be undone.`)) return;
    try {
      await api.delete(`/platform/companies/${c.id}`);
      toast.success("Company deleted");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const sendInvitation = async (e) => {
    e.preventDefault();
    if (!invEmail) return;
    setCreatingInv(true);
    try {
      const r = await api.post("/platform/invitations", {
        email: invEmail,
        company_name_hint: invHint,
        subscription_tier: invTier,
        subscription_days: Number(invDays),
        app_url: window.location.origin,
      });
      const emailOk = r.data.email_result?.ok;
      toast.success(emailOk ? `Invitation emailed to ${invEmail}` : `Invitation created (email not sent — share the link)`);
      setInvEmail("");
      setInvHint("");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    } finally {
      setCreatingInv(false);
    }
  };

  const revokeInv = async (inv) => {
    if (!confirm(`Revoke invitation for ${inv.email}?`)) return;
    await api.post(`/platform/invitations/${inv.id}/revoke`);
    toast.success("Invitation revoked");
    load();
  };

  const deleteInv = async (inv) => {
    if (!confirm(`Delete invitation for ${inv.email}?`)) return;
    await api.delete(`/platform/invitations/${inv.id}`);
    load();
  };

  const copy = async (url) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success("Link copied");
    } catch {
      window.prompt("Copy this link:", url);
    }
  };

  const setTier = (id, tier) => updateCompany(id, { subscription_tier: tier });
  const setStatus = (id, status, reason) => updateCompany(id, { status, suspended_reason: reason || null });
  const setExpiry = (id, dateStr) =>
    updateCompany(id, {
      subscription_expires_at: dateStr ? new Date(dateStr).toISOString() : "",
    });

  return (
    <div className="min-h-screen bg-[#F9F8F6] app-paper" data-testid="platform-console">
      {/* Top bar */}
      <header className="bg-[#1C1917] text-white">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#C07C5B] text-white flex items-center justify-center">
              <ShieldCheck size={18} />
            </div>
            <div>
              <div className="font-heading font-bold leading-none">Platform Console</div>
              <div className="text-xs text-white/70 mt-1">Remodel Pro — Platform owner</div>
            </div>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <button onClick={load} className="text-white/80 hover:text-white inline-flex items-center gap-1" data-testid="platform-refresh-btn">
              <RefreshCw size={14} /> Refresh
            </button>
            <div className="text-white/70 hidden md:block">{user?.email}</div>
            <button
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
              data-testid="platform-logout-btn"
              className="inline-flex items-center gap-1 bg-white/10 hover:bg-white/20 px-3 py-1.5 rounded-md"
            >
              <LogOut size={14} /> Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-6 py-8 space-y-8">
        {/* Stats */}
        {stats && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Companies" value={stats.total_companies} icon={Building2} accent="bg-[#F3F0EA] text-[#2B4C3B]" />
            <StatCard label="Active" value={stats.active_companies} icon={CheckCircle2} accent="bg-[#E8F0E0] text-[#3F6212]" />
            <StatCard label="Suspended" value={stats.suspended_companies} icon={PauseCircle} accent="bg-[#FDECEC] text-[#991B1B]" />
            <StatCard label="Open invites" value={stats.pending_invitations} icon={Mail} accent="bg-[#FFF1E5] text-[#B45309]" />
          </div>
        )}

        {/* Companies */}
        <section className="bg-white border border-[#E5E0D8] rounded-md">
          <div className="px-6 py-4 border-b border-[#E5E0D8]">
            <h2 className="font-heading text-xl font-bold">Tenant Companies</h2>
            <p className="text-xs text-[#57534E] mt-1">Suspend, change subscription, or set an expiration date. Suspending blocks login immediately for that company's users.</p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="companies-table">
              <thead className="text-left text-[#57534E] bg-[#F9F8F6]">
                <tr className="border-b border-[#E5E0D8]">
                  <th className="px-6 py-3 font-medium">Company</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Tier</th>
                  <th className="px-6 py-3 font-medium">Expires</th>
                  <th className="px-6 py-3 font-medium text-right">Users</th>
                  <th className="px-6 py-3 font-medium text-right">Quotes</th>
                  <th className="px-6 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={7} className="px-6 py-12 text-center text-[#57534E]">Loading…</td></tr>
                ) : companies.length === 0 ? (
                  <tr><td colSpan={7} className="px-6 py-12 text-center text-[#57534E]">No companies yet — send an invitation below.</td></tr>
                ) : (
                  companies.map((c) => {
                    const dl = daysFromNow(c.subscription_expires_at);
                    return (
                      <tr key={c.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]" data-testid={`company-row-${c.id}`}>
                        <td className="px-6 py-3">
                          <div className="font-semibold">{c.name}</div>
                          <div className="text-xs text-[#57534E]">{c.email}</div>
                        </td>
                        <td className="px-6 py-3">
                          <StatusBadge status={c.status} expires={c.subscription_expires_at} />
                          {c.suspended_reason && (
                            <div className="text-xs text-[#991B1B] mt-1">{c.suspended_reason}</div>
                          )}
                        </td>
                        <td className="px-6 py-3">
                          <select
                            value={c.subscription_tier || "trial"}
                            onChange={(e) => setTier(c.id, e.target.value)}
                            data-testid={`tier-select-${c.id}`}
                            className="bg-white border border-[#E5E0D8] rounded-md px-2 py-1 text-sm capitalize"
                          >
                            {TIERS.map((t) => (
                              <option key={t} value={t}>{t}</option>
                            ))}
                          </select>
                        </td>
                        <td className="px-6 py-3">
                          <input
                            type="date"
                            value={c.subscription_expires_at ? new Date(c.subscription_expires_at).toISOString().slice(0, 10) : ""}
                            onChange={(e) => setExpiry(c.id, e.target.value)}
                            data-testid={`expiry-${c.id}`}
                            className="bg-white border border-[#E5E0D8] rounded-md px-2 py-1 text-sm"
                          />
                          {dl !== null && (
                            <div className={`text-xs mt-1 ${dl < 0 ? "text-[#991B1B]" : dl < 14 ? "text-[#B45309]" : "text-[#57534E]"}`}>
                              {dl < 0 ? `${-dl}d ago` : `in ${dl}d`}
                            </div>
                          )}
                        </td>
                        <td className="px-6 py-3 text-right tabular">{c.users_count}</td>
                        <td className="px-6 py-3 text-right tabular">{c.quotes_count}</td>
                        <td className="px-6 py-3 text-right whitespace-nowrap">
                          {c.status === "active" ? (
                            <button
                              onClick={() => {
                                const reason = prompt(`Reason for suspending "${c.name}"?`, "Subscription paused");
                                if (reason === null) return;
                                setStatus(c.id, "suspended", reason);
                              }}
                              data-testid={`suspend-${c.id}`}
                              className="inline-flex items-center gap-1 text-[#991B1B] hover:bg-[#FDECEC] px-2 py-1 rounded text-xs font-semibold"
                            >
                              <Ban size={12} /> Suspend
                            </button>
                          ) : (
                            <button
                              onClick={() => setStatus(c.id, "active", null)}
                              data-testid={`reactivate-${c.id}`}
                              className="inline-flex items-center gap-1 text-[#3F6212] hover:bg-[#E8F0E0] px-2 py-1 rounded text-xs font-semibold"
                            >
                              <CheckCircle2 size={12} /> Reactivate
                            </button>
                          )}
                          <button
                            onClick={() => deleteCompany(c)}
                            data-testid={`delete-company-${c.id}`}
                            className="inline-flex items-center gap-1 text-[#991B1B] hover:bg-[#FDECEC] px-2 py-1 rounded text-xs font-semibold ml-1"
                          >
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Invitations */}
        <section className="bg-white border border-[#E5E0D8] rounded-md">
          <div className="px-6 py-4 border-b border-[#E5E0D8]">
            <h2 className="font-heading text-xl font-bold">Invitations</h2>
            <p className="text-xs text-[#57534E] mt-1">Only invited companies can sign up. Email delivery uses Resend when configured — otherwise copy the link.</p>
          </div>

          <form onSubmit={sendInvitation} data-testid="invite-form" className="px-6 py-5 border-b border-[#E5E0D8] grid grid-cols-1 md:grid-cols-5 gap-3 items-end">
            <div className="md:col-span-2">
              <Label>Recipient Email *</Label>
              <input
                type="email"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                required
                placeholder="founder@acmepros.com"
                data-testid="invite-email-input"
                className="input"
              />
            </div>
            <div>
              <Label>Company Hint</Label>
              <input value={invHint} onChange={(e) => setInvHint(e.target.value)} placeholder="Acme Pros" data-testid="invite-hint-input" className="input" />
            </div>
            <div>
              <Label>Tier</Label>
              <select value={invTier} onChange={(e) => setInvTier(e.target.value)} data-testid="invite-tier-input" className="input capitalize">
                {TIERS.map((t) => (<option key={t} value={t}>{t}</option>))}
              </select>
            </div>
            <div>
              <Label>Days</Label>
              <input type="number" min="1" max="3650" value={invDays} onChange={(e) => setInvDays(e.target.value)} data-testid="invite-days-input" className="input tabular" />
            </div>
            <div className="md:col-span-5">
              <button
                disabled={creatingInv}
                data-testid="invite-send-btn"
                className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium disabled:opacity-60"
              >
                <Send size={16} /> {creatingInv ? "Sending…" : "Create & Email Invitation"}
              </button>
            </div>
          </form>

          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="invitations-table">
              <thead className="text-left text-[#57534E] bg-[#F9F8F6]">
                <tr className="border-b border-[#E5E0D8]">
                  <th className="px-6 py-3 font-medium">Email</th>
                  <th className="px-6 py-3 font-medium">Tier / Days</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Created</th>
                  <th className="px-6 py-3"></th>
                </tr>
              </thead>
              <tbody>
                {invitations.length === 0 ? (
                  <tr><td colSpan={5} className="px-6 py-10 text-center text-[#57534E]">No invitations yet.</td></tr>
                ) : (
                  invitations.map((inv) => {
                    const used = !!inv.used_at;
                    return (
                      <tr key={inv.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]" data-testid={`invite-row-${inv.id}`}>
                        <td className="px-6 py-3">
                          <div className="font-semibold">{inv.email}</div>
                          {inv.company_name_hint && (
                            <div className="text-xs text-[#57534E]">{inv.company_name_hint}</div>
                          )}
                        </td>
                        <td className="px-6 py-3">
                          <TierBadge tier={inv.subscription_tier} />
                          <span className="text-xs text-[#57534E] ml-2">{inv.subscription_days}d</span>
                        </td>
                        <td className="px-6 py-3">
                          {used ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-[#E8F0E0] text-[#3F6212]">
                              <CheckCircle2 size={12} /> Accepted
                            </span>
                          ) : inv.is_revoked ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-[#FDECEC] text-[#991B1B]">
                              <Ban size={12} /> Revoked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-bold bg-[#FFF1E5] text-[#B45309]">
                              <Clock size={12} /> Pending
                            </span>
                          )}
                        </td>
                        <td className="px-6 py-3 text-[#57534E]">{fmtDate(inv.created_at)}</td>
                        <td className="px-6 py-3 text-right whitespace-nowrap">
                          {!used && !inv.is_revoked && inv.accept_url && (
                            <button onClick={() => copy(inv.accept_url)} data-testid={`copy-invite-${inv.id}`} className="inline-flex items-center gap-1 text-[#2B4C3B] hover:bg-[#F3F0EA] px-2 py-1 rounded text-xs font-semibold">
                              <Copy size={12} /> Copy link
                            </button>
                          )}
                          {!used && !inv.is_revoked && (
                            <button onClick={() => revokeInv(inv)} data-testid={`revoke-invite-${inv.id}`} className="inline-flex items-center gap-1 text-[#991B1B] hover:bg-[#FDECEC] px-2 py-1 rounded text-xs font-semibold ml-1">
                              <Ban size={12} /> Revoke
                            </button>
                          )}
                          <button onClick={() => deleteInv(inv)} data-testid={`delete-invite-${inv.id}`} className="inline-flex items-center gap-1 text-[#991B1B] hover:bg-[#FDECEC] px-2 py-1 rounded text-xs font-semibold ml-1">
                            <Trash2 size={12} />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </section>
      </main>

      <style>{`.input{background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;width:100%;font-size:14px}.input:focus{outline:none;box-shadow:0 0 0 2px rgba(43,76,59,.2);border-color:transparent}`}</style>
    </div>
  );
}

const StatCard = ({ label, value, icon: Icon, accent }) => (
  <div className="bg-white border border-[#E5E0D8] rounded-md p-5 flex items-start justify-between">
    <div>
      <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">{label}</div>
      <div className="font-heading text-3xl font-extrabold mt-2 tabular">{value}</div>
    </div>
    <div className={`w-10 h-10 rounded-md flex items-center justify-center ${accent}`}>
      <Icon size={18} />
    </div>
  </div>
);

const Label = ({ children }) => (
  <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold block mb-1">
    {children}
  </span>
);
