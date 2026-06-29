import React, { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Hammer, ArrowRight } from "lucide-react";
import { toast } from "sonner";

export default function RegisterCompanyPage() {
  const { user, registerCompany } = useAuth();
  const navigate = useNavigate();
  const [companyName, setCompanyName] = useState("");
  const [adminName, setAdminName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (user && user !== false) return <Navigate to="/" replace />;

  const submit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const r = await registerCompany(companyName.trim(), adminName.trim(), email.trim(), password);
    setSubmitting(false);
    if (r.ok) {
      toast.success(`Welcome, ${companyName.trim()}!`);
      navigate("/company");
    } else {
      setError(r.error);
    }
  };

  return (
    <div className="min-h-screen flex">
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
            One workspace. Your brand. Your prices.
          </h1>
          <p className="mt-3 text-white/80 max-w-md">
            Spin up your own private quoting workspace in 30 seconds — your product catalog, your
            discount caps, your company name on every quote.
          </p>
        </div>
      </div>

      <div className="w-full md:w-1/2 flex items-center justify-center p-8 bg-[#F9F8F6] app-paper">
        <form
          onSubmit={submit}
          className="w-full max-w-md bg-white border border-[#E5E0D8] rounded-md p-8 shadow-sm"
          data-testid="register-form"
        >
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="w-10 h-10 rounded-md bg-[#2B4C3B] flex items-center justify-center text-white">
              <Hammer size={20} />
            </div>
            <div className="font-heading text-xl font-bold">Remodel Pro</div>
          </div>
          <h2 className="font-heading text-2xl font-bold">Create your company</h2>
          <p className="text-sm text-[#57534E] mt-1">
            You'll be set up as the first admin — invite reps and managers later.
          </p>

          <div className="mt-6 space-y-4">
            <Field label="Company Name *">
              <input
                data-testid="register-company-name-input"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                required
                placeholder="Acme Renovations"
                className="input"
              />
            </Field>
            <Field label="Your Full Name *">
              <input
                data-testid="register-admin-name-input"
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                required
                className="input"
              />
            </Field>
            <Field label="Email *">
              <input
                data-testid="register-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="input"
              />
            </Field>
            <Field label="Password * (min 6 chars)">
              <input
                data-testid="register-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={6}
                className="input"
              />
            </Field>
            {error && (
              <div
                data-testid="register-error"
                className="text-sm text-[#991B1B] bg-[#FDECEC] border border-[#F3CDCD] rounded-md p-2"
              >
                {error}
              </div>
            )}
            <button
              data-testid="register-submit-button"
              disabled={submitting}
              className="w-full bg-[#2B4C3B] hover:bg-[#1F382B] text-white py-2.5 rounded-md font-medium transition-colors disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              {submitting ? "Creating…" : (<>Create Workspace <ArrowRight size={16} /></>)}
            </button>
            <div className="text-center text-sm text-[#57534E]">
              Already have an account?{" "}
              <Link to="/login" className="text-[#2B4C3B] font-semibold hover:underline" data-testid="register-login-link">
                Sign in
              </Link>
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
