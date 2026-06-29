import React from "react";
import { API_BASE } from "../lib/api";
import { Building2 } from "lucide-react";

/**
 * Render the current user's company logo (authenticated via ?auth=token).
 * - className controls sizing
 * - shows a placeholder if no logo
 */
export function CompanyLogo({ hasLogo, className = "", iconSize = 18, alt = "Company logo" }) {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
  if (!hasLogo || !token) {
    return (
      <div className={`flex items-center justify-center bg-[#F3F0EA] text-[#A8A29E] ${className}`} aria-label="No logo">
        <Building2 size={iconSize} />
      </div>
    );
  }
  // Cache-bust by token so a re-upload visibly refreshes
  const src = `${API_BASE}/company/logo?auth=${encodeURIComponent(token)}`;
  return <img src={src} alt={alt} className={`object-contain ${className}`} />;
}

/**
 * Logo for the public signing page (no auth required — keyed by the quote's signing_token).
 */
export function PublicCompanyLogo({ token, hasLogo, className = "", iconSize = 18, alt = "Company logo" }) {
  if (!hasLogo || !token) {
    return (
      <div className={`flex items-center justify-center bg-[#F3F0EA] text-[#A8A29E] ${className}`} aria-label="No logo">
        <Building2 size={iconSize} />
      </div>
    );
  }
  const src = `${API_BASE}/public/quotes/${token}/logo`;
  return <img src={src} alt={alt} className={`object-contain ${className}`} />;
}
