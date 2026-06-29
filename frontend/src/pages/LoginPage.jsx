import React, { useState } from "react";
import { useNavigate, Navigate, Link } from "react-router-dom";
import { useAuth } from "../lib/auth";
import { Hammer } from "lucide-react";
import { toast } from "sonner";

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("admin@remodelpro.com");
  const [password, setPassword] = useState("Admin@123");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  if (user && user !== false) {
    return <Navigate to={user.role === "superadmin" ? "/platform" : "/"} replace />;
  }

  const onSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError("");
    const r = await login(email, password);
    setSubmitting(false);
    if (r.ok) {
      toast.success("Welcome back");
      // role is set in user state after refresh; reading from localStorage token would be flaky.
      // Easiest: hard-navigate based on /auth/me which has refreshed already.
      try {
        const api = (await import("../lib/api")).default;
        const me = await api.get("/auth/me");
        navigate(me.data.role === "superadmin" ? "/platform" : "/");
      } catch {
        navigate("/");
      }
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
            "url(https://images.unsplash.com/photo-1649083048770-82e8ffd80431?crop=entropy&cs=srgb&fm=jpg&ixid=M3w4NjA1NDh8MHwxfHNlYXJjaHwyfHxtb2Rlcm4lMjBpbnRlcmlvciUyMHJlbW9kZWxpbmd8ZW58MHx8fHwxNzgwMDE0OTU0fDA&ixlib=rb-4.1.0&q=85)",
        }}
      >
        <div className="absolute inset-0 bg-black/40" />
        <div className="absolute bottom-10 left-10 right-10 text-white">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-10 h-10 rounded-md bg-white/15 backdrop-blur flex items-center justify-center">
              <Hammer size={20} />
            </div>
            <div className="font-heading text-xl font-bold">Remodel Pro</div>
          </div>
          <h1 className="font-heading text-4xl lg:text-5xl font-extrabold leading-tight">
            Quote, contract, and close — all in one craftsman-grade workspace.
          </h1>
          <p className="mt-3 text-white/80 max-w-md">
            Built for remodeling teams who treat every project like a portfolio piece.
          </p>
        </div>
      </div>

      <div className="w-full md:w-1/2 flex items-center justify-center p-8 bg-[#F9F8F6] app-paper">
        <form
          onSubmit={onSubmit}
          className="w-full max-w-sm bg-white border border-[#E5E0D8] rounded-md p-8 shadow-sm"
          data-testid="login-form"
        >
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="w-10 h-10 rounded-md bg-[#2B4C3B] flex items-center justify-center text-white">
              <Hammer size={20} />
            </div>
            <div className="font-heading text-xl font-bold">Remodel Pro</div>
          </div>
          <h2 className="font-heading text-2xl font-bold">Sign in</h2>
          <p className="text-sm text-[#57534E] mt-1">Access your remodel quoting workspace.</p>

          <div className="mt-6 space-y-4">
            <div>
              <label className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
                Email
              </label>
              <input
                data-testid="login-email-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="mt-1 w-full bg-white border border-[#E5E0D8] rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#2B4C3B] focus:border-transparent"
              />
            </div>
            <div>
              <label className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
                Password
              </label>
              <input
                data-testid="login-password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                className="mt-1 w-full bg-white border border-[#E5E0D8] rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#2B4C3B] focus:border-transparent"
              />
            </div>
            {error && (
              <div
                data-testid="login-error"
                className="text-sm text-[#991B1B] bg-[#FDECEC] border border-[#F3CDCD] rounded-md p-2"
              >
                {error}
              </div>
            )}
            <button
              data-testid="login-submit-button"
              disabled={submitting}
              className="w-full bg-[#2B4C3B] hover:bg-[#1F382B] text-white py-2.5 rounded-md font-medium transition-colors disabled:opacity-60"
            >
              {submitting ? "Signing in…" : "Sign in"}
            </button>
            <p className="text-xs text-[#57534E] text-center mt-2">
              Default admin: <span className="font-mono">admin@remodelpro.com</span> /{" "}
              <span className="font-mono">Admin@123</span>
            </p>
            <div className="text-center mt-4 pt-4 border-t border-[#E5E0D8] space-y-2">
              <p className="text-xs text-[#57534E]">
                New companies must be invited by the platform owner.
              </p>
              <a href="/about" className="text-xs text-[#2B4C3B] hover:underline font-medium" data-testid="login-about-link">
                Learn about Remodel Pro →
              </a>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
