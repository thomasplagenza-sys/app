import React, { useEffect, useState } from "react";
import { useParams, Navigate, useNavigate, Link } from "react-router-dom";
import axios from "axios";
import { useAuth } from "../lib/auth";
import { API_BASE, formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { Hammer, ArrowRight, ShieldCheck, AlertCircle } from "lucide-react";

const pub = axios.create({ baseURL: API_BASE });

export default function AcceptInvitePage() {
  const { token } = useParams();
  const navigate = useNavigate();
  const { user, registerCompany } = useAuth();
  const [invite, setInvite] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [companyName, setCompanyName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const r = await pub.get(`/public/invitations/${token}`);
        setInvite(r.data);
        setCompanyName(r.data.company_name_hint || "");
      } catch (e) {
        setLoadError(formatApiErrorDetail(e.response?.data?.detail) || "Invitation not found");
      }
    })();
  }, [token]);

  if (user && user !== false) return <Navigate to="/" replace />;

  if (loadError) {
    return (
      <CenteredCard>
        <AlertCircle size={36} className="text-[#991B1B] mx-auto" />
        <h2 className="font-heading text-2xl font-bold mt-3">Invitation unavailable</h2>
        <p className="text-[#57534E] mt-2">{loadError}</p>
        <Link to="/login" className="inline-block mt-4 text-[#2B4C3B] font-semibold hover:underline">
          Go to sign in →
        </Link>
      </CenteredCard>
    );
  }
  if (!invite) return <CenteredCard><p className="text-[#57534E]">Loading invitation…</p></CenteredCard>;

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const r = await registerCompany(companyName.trim(), adminName.trim(), invite.email, password, token);
    setSubmitting(false);
    if (r.ok) {
      toast.success(`Welcome to ${companyName.trim()}!`);
      navigate("/company");
    } else {
      setError(r.error);
    }
  };

  return (
    <div className="min-h-screen flex" data-testid="accept-invite-page">
      <div
        className="hidden md:block md:w-1/2 bg-cover bg-center relative"
        style={{
          backgroundImage:
            "url(https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwxfHxraXRjaGVuJTIwcmVtb2RlbHxlbnwwfHx8fDE3ODAwMTk2NzN8MA&ixlib=rb-4.1.0&q=85)",
        }}
      >
        <div className="absolute inset-0 bg-black/45" />
        <div className="absolute bottom-10 left-10 right-10 text-white">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-10 h-10 rounded-md bg-white/15 backdrop-blur flex items-center justify-center">
              <Hammer size={20} />
            </div>
            <div className="font-heading text-xl font-bold">Remodel Pro</div>
          </div>
          <h1 className="font-heading text-4xl lg:text-5xl font-extrabold leading-tight">
            You're invited. Let's get your workspace set up.
          </h1>
          <p className="mt-3 text-white/80 max-w-md">
            Your account starts on the <span className="capitalize font-semibold">{invite.subscription_tier}</span> tier with a {invite.subscription_days}-day window.
          </p>
        </div>
      </div>

      <div className="w-full md:w-1/2 flex items-center justify-center p-8 bg-[#F9F8F6] app-paper">
        <form onSubmit={submit} className="w-full max-w-md bg-white border border-[#E5E0D8] rounded-md p-8 shadow-sm" data-testid="accept-invite-form">
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="w-10 h-10 rounded-md bg-[#2B4C3B] flex items-center justify-center text-white">
              <Hammer size={20} />
            </div>
            <div className="font-heading text-xl font-bold">Remodel Pro</div>
          </div>
          <div className="flex items-center gap-2 mb-1 text-xs uppercase tracking-[0.2em] text-[#C07C5B] font-bold">
            <ShieldCheck size={14} /> Verified Invitation
          </div>
          <h2 className="font-heading text-2xl font-bold">Create your workspace</h2>
          <p className="text-sm text-[#57534E] mt-1">
            Invited as <strong>{invite.email}</strong> · <span className="capitalize">{invite.subscription_tier}</span> tier · {invite.subscription_days}-day access
          </p>

          <div className="mt-6 space-y-4">
            <Field label="Company Name *">
              <input
                data-testid="accept-company-name"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
                placeholder="Acme Renovations"
                className="input"
              />
            </Field>
            <Field label="Your Full Name *">
              <input
                data-testid="accept-admin-name"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                required
                className="input"
              />
            </Field>
            <Field label="Email (locked to invitation)">
              <input value={invite.email} disabled className="input bg-[#F3F0EA] text-[#57534E]" />
            </Field>
            <Field label="Password * (min 6 chars)">
              <input
                data-testid="accept-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="input"
              />
            </Field>
            {error && (
              <div data-testid="accept-error" className="text-sm text-[#991B1B] bg-[#FDECEC] border border-[#F3CDCD] rounded-md p-2">
                {error}
              </div>
            )}
            <button
              data-testid="accept-submit-btn"
              disabled={submitting}
              className="w-full bg-[#2B4C3B] hover:bg-[#1F382B] text-white py-2.5 rounded-md font-medium disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {submitting ? "Creating…" : (<>Activate Workspace <ArrowRight size={16} /></>)}
            </button>
            <div className="text-center text-sm text-[#57534E]">
              Already have an account? <Link to="/login" className="text-[#2B4C3B] font-semibold hover:underline">Sign in</Link>
            </div>
          </div>
        </form>
      </div>
      <style>{`.input{background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;width:100%;font-size:14px}.input:focus{outline:none;box-shadow:0 0 0 2px rgba(43,76,59,.2);border-color:transparent}`}</style>
    </div>
  );
}

const Field = ({ label, children }) => (
  <label className="block">
    <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">{label}</span>
    <div className="mt-1">{children}</div>
  </label>
);

const CenteredCard = ({ children }) => (
  <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6] app-paper p-6">
    <div className="max-w-md w-full bg-white border border-[#E5E0D8] rounded-md p-8 text-center">{children}</div>
  </div>
);
