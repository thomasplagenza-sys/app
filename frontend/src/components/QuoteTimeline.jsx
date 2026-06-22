import React from "react";
import {
  FilePlus,
  Send,
  Eye,
  PenLine,
  Receipt,
  Mail,
  AlertCircle,
  CheckCircle2,
  XCircle,
  Clock,
} from "lucide-react";

const ICON_MAP = {
  created: { icon: FilePlus, color: "#2B4C3B", bg: "#F3F0EA", label: "Created" },
  status_changed: { icon: Clock, color: "#57534E", bg: "#F3F0EA", label: "Status changed" },
  emailed: { icon: Mail, color: "#B45309", bg: "#FFF1E5", label: "Emailed to customer" },
  email_failed: { icon: AlertCircle, color: "#991B1B", bg: "#FDECEC", label: "Email failed" },
  viewed: { icon: Eye, color: "#1E4A7B", bg: "#E5EEF7", label: "Viewed by customer" },
  signed: { icon: PenLine, color: "#3F6212", bg: "#E8F0E0", label: "Signed by customer" },
  invoiced: { icon: Receipt, color: "#1E4A7B", bg: "#E5EEF7", label: "Invoice created" },
};

const statusBadge = (status) => {
  const palette = {
    draft: ["#F3F0EA", "#57534E"],
    sent: ["#FFF1E5", "#B45309"],
    accepted: ["#E8F0E0", "#3F6212"],
    rejected: ["#FDECEC", "#991B1B"],
    invoiced: ["#E5EEF7", "#1E4A7B"],
  }[status] || ["#F3F0EA", "#57534E"];
  return (
    <span
      className="inline-block px-2 py-0.5 rounded-md text-xs font-semibold capitalize ml-1"
      style={{ backgroundColor: palette[0], color: palette[1] }}
    >
      {status}
    </span>
  );
};

const relativeTime = (iso) => {
  try {
    const d = new Date(iso);
    const diff = (Date.now() - d.getTime()) / 1000;
    if (diff < 60) return "just now";
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    if (diff < 604800) return `${Math.floor(diff / 86400)}d ago`;
    return d.toLocaleDateString();
  } catch {
    return "";
  }
};

const eventDescription = (e) => {
  switch (e.type) {
    case "created":
      return (
        <>
          Quote created by <strong>{e.actor_name || "Unknown"}</strong>
        </>
      );
    case "status_changed":
      return (
        <>
          <strong>{e.actor_name || "System"}</strong> changed status{" "}
          {e.meta?.from && statusBadge(e.meta.from)} → {statusBadge(e.meta?.to)}
        </>
      );
    case "emailed":
      return (
        <>
          Signing link emailed to <strong>{e.meta?.recipient}</strong> by{" "}
          <strong>{e.actor_name}</strong>
        </>
      );
    case "email_failed":
      return (
        <>
          Email to <strong>{e.meta?.recipient}</strong> failed
          {e.meta?.error ? <> — {e.meta.error}</> : null}
        </>
      );
    case "viewed":
      return (
        <>
          Customer opened the signing link
          {e.meta?.ip ? <span className="text-[#57534E]"> · {e.meta.ip}</span> : null}
        </>
      );
    case "signed":
      return (
        <>
          Signed by <strong>{e.actor_name}</strong> electronically
        </>
      );
    case "invoiced":
      return (
        <>
          Converted to invoice{" "}
          <span className="font-mono font-semibold">{e.meta?.invoice_number}</span> by{" "}
          <strong>{e.actor_name}</strong>
        </>
      );
    default:
      return e.type;
  }
};

export default function QuoteTimeline({ events = [] }) {
  // Sort newest first
  const sorted = [...events].sort((a, b) => (a.at < b.at ? 1 : -1));

  if (sorted.length === 0) {
    return (
      <div className="text-sm text-[#57534E] text-center py-6" data-testid="timeline-empty">
        No activity yet.
      </div>
    );
  }

  return (
    <ol className="relative" data-testid="quote-timeline">
      <span className="absolute left-[15px] top-1 bottom-1 w-px bg-[#E5E0D8]" aria-hidden="true" />
      {sorted.map((e) => {
        const cfg = ICON_MAP[e.type] || ICON_MAP.status_changed;
        const Icon = cfg.icon;
        return (
          <li key={e.id || e.at + e.type} className="relative pl-12 py-3" data-testid={`event-${e.type}`}>
            <div
              className="absolute left-0 top-3 w-8 h-8 rounded-full flex items-center justify-center"
              style={{ backgroundColor: cfg.bg, color: cfg.color }}
            >
              <Icon size={15} />
            </div>
            <div className="text-sm leading-relaxed">{eventDescription(e)}</div>
            <div className="text-xs text-[#57534E] mt-0.5">
              {relativeTime(e.at)} · {new Date(e.at).toLocaleString()}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
