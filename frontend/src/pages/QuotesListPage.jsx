import React, { useEffect, useState } from "react";
import api from "../lib/api";
import { Link } from "react-router-dom";
import { StatusBadge } from "./DashboardPage";
import { FilePlus } from "lucide-react";

const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export default function QuotesListPage() {
  const [quotes, setQuotes] = useState([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [q, setQ] = useState("");
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const r = await api.get("/quotes", { params: statusFilter ? { status: statusFilter } : {} });
    setQuotes(r.data);
    setLoading(false);
  };
  useEffect(() => {
    load(); // eslint-disable-next-line
  }, [statusFilter]);

  const filtered = quotes.filter((x) => {
    if (!q) return true;
    const t = q.toLowerCase();
    return (
      x.quote_number.toLowerCase().includes(t) ||
      x.customer.name.toLowerCase().includes(t) ||
      (x.customer.project_name || "").toLowerCase().includes(t)
    );
  });

  return (
    <div className="space-y-6" data-testid="quotes-list-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">All Quotes</div>
          <h1 className="font-heading text-4xl font-extrabold mt-1">Quotes</h1>
        </div>
        <Link
          to="/quotes/new"
          data-testid="quotes-list-new-btn"
          className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium"
        >
          <FilePlus size={16} /> New Quote
        </Link>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-md p-4 flex flex-wrap gap-3 items-center">
        <input
          data-testid="quotes-search"
          placeholder="Search by quote #, customer, project…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="flex-1 min-w-[240px] bg-white border border-[#E5E0D8] rounded-md px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#2B4C3B]"
        />
        <select
          data-testid="quotes-status-filter"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-white border border-[#E5E0D8] rounded-md px-3 py-2"
        >
          <option value="">All statuses</option>
          <option value="draft">Draft</option>
          <option value="sent">Sent</option>
          <option value="accepted">Accepted</option>
          <option value="rejected">Rejected</option>
          <option value="invoiced">Invoiced</option>
        </select>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-md overflow-hidden">
        <table className="w-full tabular text-sm">
          <thead className="text-left text-[#57534E] bg-[#F9F8F6]">
            <tr className="border-b border-[#E5E0D8]">
              <th className="px-6 py-3 font-medium">Quote #</th>
              <th className="px-6 py-3 font-medium">Customer</th>
              <th className="px-6 py-3 font-medium">Project</th>
              <th className="px-6 py-3 font-medium">Created By</th>
              <th className="px-6 py-3 font-medium">Status</th>
              <th className="px-6 py-3 font-medium text-right">Retail</th>
              <th className="px-6 py-3 font-medium text-right">Discount</th>
              <th className="px-6 py-3 font-medium text-right">Sales Price</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-[#57534E]">
                  Loading…
                </td>
              </tr>
            ) : filtered.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-6 py-12 text-center text-[#57534E]">
                  No quotes found.
                </td>
              </tr>
            ) : (
              filtered.map((qq) => (
                <tr key={qq.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]">
                  <td className="px-6 py-3 font-mono">
                    <Link
                      to={`/quotes/${qq.id}`}
                      data-testid={`quote-link-${qq.quote_number}`}
                      className="text-[#2B4C3B] hover:underline"
                    >
                      {qq.quote_number}
                    </Link>
                  </td>
                  <td className="px-6 py-3">{qq.customer.name}</td>
                  <td className="px-6 py-3">{qq.customer.project_name || "—"}</td>
                  <td className="px-6 py-3 text-[#57534E]">{qq.created_by_name}</td>
                  <td className="px-6 py-3">
                    <StatusBadge status={qq.status} />
                  </td>
                  <td className="px-6 py-3 text-right">{fmt(qq.total_retail)}</td>
                  <td className="px-6 py-3 text-right">{qq.discount_percent.toFixed(2)}%</td>
                  <td className="px-6 py-3 text-right font-semibold">{fmt(qq.sales_price)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
