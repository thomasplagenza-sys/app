import React, { useEffect, useState } from "react";
import { useAuth } from "../lib/auth";
import api from "../lib/api";
import { AlertCircle, Clock, X } from "lucide-react";
import { Link } from "react-router-dom";

/**
 * Shows a banner when:
 *  - the company is suspended (hard block)
 *  - or the subscription is expiring within EXPIRY_WARN_DAYS
 *  - or it has already expired
 */
const EXPIRY_WARN_DAYS = 14;

export default function SubscriptionBanner() {
  const { user } = useAuth();
  const [company, setCompany] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const [blocked, setBlocked] = useState(null); // { code, message } when API returns 402

  useEffect(() => {
    if (!user || user.role === "superadmin") return;
    api.get("/company").then((r) => setCompany(r.data)).catch(() => {});
    const handler = (e) => setBlocked(e.detail || { code: "subscription_blocked", message: "Subscription blocked" });
    window.addEventListener("subscription-blocked", handler);
    return () => window.removeEventListener("subscription-blocked", handler);
  }, [user]);

  if (!user || user.role === "superadmin") return null;

  // If API blocked us, that's the highest signal — show banner regardless of company doc
  let level = null; // "suspended" | "expired" | "warn" | null
  let message = "";
  if (blocked) {
    level = blocked.code === "company_suspended" ? "suspended" : "expired";
    message = blocked.message;
  } else if (company) {
    if (company.status === "suspended") {
      level = "suspended";
      message = company.suspended_reason || "This workspace is suspended. Contact the platform administrator.";
    } else if (company.subscription_expires_at) {
      const ms = new Date(company.subscription_expires_at).getTime() - Date.now();
      const days = Math.ceil(ms / (1000 * 60 * 60 * 24));
      if (days < 0) {
        level = "expired";
        message = `Subscription expired ${-days} day${-days === 1 ? "" : "s"} ago.`;
      } else if (days <= EXPIRY_WARN_DAYS) {
        level = "warn";
        message = `Your ${company.subscription_tier} subscription expires in ${days} day${days === 1 ? "" : "s"}.`;
      }
    }
  }

  if (!level || dismissed) return null;

  const styles = {
    suspended: { bg: "bg-[#FDECEC]", border: "border-[#991B1B]/30", text: "text-[#991B1B]", icon: AlertCircle },
    expired: { bg: "bg-[#FDECEC]", border: "border-[#991B1B]/30", text: "text-[#991B1B]", icon: AlertCircle },
    warn: { bg: "bg-[#FFF1E5]", border: "border-[#B45309]/30", text: "text-[#B45309]", icon: Clock },
  }[level];
  const Icon = styles.icon;

  const heading = level === "suspended" ? "Workspace suspended" : level === "expired" ? "Subscription expired" : "Subscription expiring soon";

  return (
    <div
      className={`${styles.bg} ${styles.border} ${styles.text} border-b px-6 py-3 flex items-center gap-3`}
      data-testid="subscription-banner"
    >
      <Icon size={18} className="shrink-0" />
      <div className="flex-1 min-w-0 text-sm">
        <span className="font-semibold">{heading}.</span>{" "}
        <span className="opacity-90">{message}</span>{" "}
        {level !== "suspended" && (
          <Link to="/company" className="font-semibold underline hover:no-underline">
            Contact your platform owner
          </Link>
        )}
      </div>
      {level === "warn" && (
        <button
          onClick={() => setDismissed(true)}
          data-testid="dismiss-banner-btn"
          className="p-1 hover:bg-black/5 rounded"
          aria-label="Dismiss"
        >
          <X size={14} />
        </button>
      )}
    </div>
  );
}
