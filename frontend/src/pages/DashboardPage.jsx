import React, { useEffect, useState } from "react";
import api from "../lib/api";
import { Link } from "react-router-dom";
import { FilePlus, FileText, CheckCircle2, Receipt, DollarSign } from "lucide-react";

const StatCard = ({ label, value, sub, icon: Icon, accent, testid }) => (
  <div
    data-testid={testid}
    className="bg-white border border-[#E5E0D8] rounded-md p-5 hover:shadow-md transition-shadow"
  >
    <div className="flex items-start justify-between">
      <div>
        <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
          {label}
        </div>
        <div className="font-heading text-3xl font-extrabold mt-2 tabular">{value}</div>
        {sub && <div className="text-xs text-[#57534E] mt-1 tabular">{sub}</div>}
      </div>
      <div
        className={`w-10 h-10 rounded-md flex items-center justify-center ${accent}`}
      >
        <Icon size={18} />
      </div>
    </div>
  </div>
);

const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export default function DashboardPage() {
  const [stats, setStats] = useState(null);
  const [recent, setRecent] = useState([]);

  useEffect(() => {
    (async () => {
      const [s, q] = await Promise.all([api.get("/quotes/stats"), api.get("/quotes")]);
      setStats(s.data);
      setRecent(q.data.slice(0, 6));
    })();
  }, []);

  return (
    <div className="space-y-8" data-testid="dashboard-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
            Overview
          </div>
          <h1 className="font-heading text-4xl font-extrabold mt-1">Pipeline</h1>
          <p className="text-[#57534E] mt-1">
            All active quotes, agreed prices and outstanding invoices at a glance.
          </p>
        </div>
        <Link
          to="/quotes/new"
          data-testid="dashboard-new-quote-btn"
          className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium transition-colors"
        >
          <FilePlus size={16} /> New Quote
        </Link>
      </div>

      {stats && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <StatCard
            label="Drafts"
            value={stats.draft.count}
            sub={fmt(stats.draft.total) + " potential"}
            icon={FileText}
            accent="bg-[#F3F0EA] text-[#2B4C3B]"
            testid="stat-drafts"
          />
          <StatCard
            label="Sent"
            value={stats.sent.count}
            sub={fmt(stats.sent.total) + " awaiting"}
            icon={FileText}
            accent="bg-[#F3F0EA] text-[#C07C5B]"
            testid="stat-sent"
          />
          <StatCard
            label="Accepted"
            value={stats.accepted.count}
            sub={fmt(stats.accepted.total) + " won"}
            icon={CheckCircle2}
            accent="bg-[#E8F0E0] text-[#3F6212]"
            testid="stat-accepted"
          />
          <StatCard
            label="Invoiced"
            value={stats.invoiced.count}
            sub={fmt(stats.invoiced.total) + " billed"}
            icon={Receipt}
            accent="bg-[#FFF1E5] text-[#B45309]"
            testid="stat-invoiced"
          />
        </div>
      )}

      <div className="bg-white border border-[#E5E0D8] rounded-md">
        <div className="px-6 py-4 border-b border-[#E5E0D8] flex items-center justify-between">
          <h2 className="font-heading text-xl font-bold">Recent Quotes</h2>
          <Link to="/quotes" className="text-sm text-[#2B4C3B] hover:underline">
            View all →
          </Link>
        </div>
        {recent.length === 0 ? (
          <div className="p-16 text-center">
            <div className="font-heading text-lg font-semibold">No quotes yet</div>
            <p className="text-sm text-[#57534E] mt-1">Start your first project quote.</p>
            <Link
              to="/quotes/new"
              className="inline-flex items-center gap-2 mt-4 bg-[#C07C5B] hover:bg-[#A86A4C] text-white px-4 py-2 rounded-md font-medium"
            >
              <FilePlus size={16} /> Create Quote
            </Link>
          </div>
        ) : (
          <table className="w-full tabular text-sm">
            <thead className="text-left text-[#57534E]">
              <tr className="border-b border-[#E5E0D8]">
                <th className="px-6 py-3 font-medium">Quote #</th>
                <th className="px-6 py-3 font-medium">Customer</th>
                <th className="px-6 py-3 font-medium">Project</th>
                <th className="px-6 py-3 font-medium">Status</th>
                <th className="px-6 py-3 font-medium text-right">Sales Price</th>
              </tr>
            </thead>
            <tbody>
              {recent.map((q) => (
                <tr
                  key={q.id}
                  className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]"
                >
                  <td className="px-6 py-3 font-mono">
                    <Link
                      to={`/quotes/${q.id}`}
                      className="text-[#2B4C3B] hover:underline"
                      data-testid={`recent-quote-link-${q.quote_number}`}
                    >
                      {q.quote_number}
                    </Link>
                  </td>
                  <td className="px-6 py-3">{q.customer.name}</td>
                  <td className="px-6 py-3">{q.customer.project_name || "—"}</td>
                  <td className="px-6 py-3">
                    <StatusBadge status={q.status} />
                  </td>
                  <td className="px-6 py-3 text-right font-semibold">
                    {fmt(q.sales_price)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

export const StatusBadge = ({ status }) => {
  const map = {
    draft: ["#F3F0EA", "#57534E"],
    sent: ["#FFF1E5", "#B45309"],
    accepted: ["#E8F0E0", "#3F6212"],
    rejected: ["#FDECEC", "#991B1B"],
    invoiced: ["#E5EEF7", "#1E4A7B"],
  };
  const [bg, fg] = map[status] || map.draft;
  return (
    <span
      className="inline-block px-2 py-0.5 rounded-md text-xs font-semibold capitalize"
      style={{ backgroundColor: bg, color: fg }}
    >
      {status}
    </span>
  );
};
