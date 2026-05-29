import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { toast } from "sonner";
import { DollarSign, ArrowLeft } from "lucide-react";

const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

const StatusPill = ({ status }) => {
  const map = {
    unpaid: ["#FDECEC", "#991B1B"],
    partial: ["#FFF1E5", "#B45309"],
    paid: ["#E8F0E0", "#3F6212"],
  };
  const [bg, fg] = map[status] || map.unpaid;
  return (
    <span
      className="inline-block px-2 py-0.5 rounded-md text-xs font-semibold capitalize"
      style={{ backgroundColor: bg, color: fg }}
    >
      {status}
    </span>
  );
};

export function InvoicesListPage() {
  const [invs, setInvs] = useState([]);
  useEffect(() => {
    api.get("/invoices").then((r) => setInvs(r.data));
  }, []);

  return (
    <div className="space-y-6" data-testid="invoices-list-page">
      <div>
        <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">Billing</div>
        <h1 className="font-heading text-4xl font-extrabold mt-1">Invoices</h1>
        <p className="text-[#57534E] mt-1">Track payments and outstanding balances.</p>
      </div>
      <div className="bg-white border border-[#E5E0D8] rounded-md overflow-hidden">
        <table className="w-full tabular text-sm">
          <thead className="text-left text-[#57534E] bg-[#F9F8F6]">
            <tr className="border-b border-[#E5E0D8]">
              <th className="px-6 py-3 font-medium">Invoice #</th>
              <th className="px-6 py-3 font-medium">Quote</th>
              <th className="px-6 py-3 font-medium">Customer</th>
              <th className="px-6 py-3 font-medium">Status</th>
              <th className="px-6 py-3 font-medium text-right">Sales Price</th>
              <th className="px-6 py-3 font-medium text-right">Paid</th>
              <th className="px-6 py-3 font-medium text-right">Balance</th>
            </tr>
          </thead>
          <tbody>
            {invs.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-6 py-12 text-center text-[#57534E]">
                  No invoices yet.
                </td>
              </tr>
            ) : (
              invs.map((i) => (
                <tr key={i.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]">
                  <td className="px-6 py-3 font-mono">
                    <Link to={`/invoices/${i.id}`} data-testid={`invoice-link-${i.invoice_number}`} className="text-[#2B4C3B] hover:underline">
                      {i.invoice_number}
                    </Link>
                  </td>
                  <td className="px-6 py-3 font-mono text-[#57534E]">{i.quote_number}</td>
                  <td className="px-6 py-3">{i.customer.name}</td>
                  <td className="px-6 py-3">
                    <StatusPill status={i.status} />
                  </td>
                  <td className="px-6 py-3 text-right">{fmt(i.sales_price)}</td>
                  <td className="px-6 py-3 text-right">{fmt(i.amount_paid)}</td>
                  <td className="px-6 py-3 text-right font-semibold">
                    {fmt(i.sales_price - i.amount_paid)}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function InvoiceDetailPage() {
  const { id } = useParams();
  const [inv, setInv] = useState(null);
  const [payment, setPayment] = useState("");

  const load = async () => {
    const r = await api.get(`/invoices/${id}`);
    setInv(r.data);
  };
  useEffect(() => {
    load(); // eslint-disable-next-line
  }, [id]);

  const addPayment = async (e) => {
    e.preventDefault();
    const amt = parseFloat(payment);
    if (!amt || amt <= 0) {
      toast.error("Enter a positive amount");
      return;
    }
    try {
      await api.post(`/invoices/${id}/payments`, { amount: amt });
      toast.success("Payment recorded");
      setPayment("");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  if (!inv) return <div className="py-20 text-center text-[#57534E]">Loading…</div>;
  const balance = inv.sales_price - inv.amount_paid;

  return (
    <div className="space-y-6" data-testid="invoice-detail-page">
      <Link to="/invoices" className="text-sm text-[#2B4C3B] hover:underline inline-flex items-center gap-1">
        <ArrowLeft size={14} /> All invoices
      </Link>
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">Invoice</span>
            <StatusPill status={inv.status} />
          </div>
          <h1 className="font-heading text-4xl font-extrabold mt-1 font-mono">
            {inv.invoice_number}
          </h1>
          <p className="text-[#57534E] mt-1">
            From quote{" "}
            <Link to={`/quotes/${inv.quote_id}`} className="text-[#2B4C3B] hover:underline font-mono">
              {inv.quote_number}
            </Link>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-[#E5E0D8] rounded-md p-8">
          <div className="font-heading text-2xl font-extrabold text-[#2B4C3B]">Remodel Pro</div>
          <div className="text-sm text-[#57534E]">Project Invoice</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-6">
            <div>
              <Label>Bill To</Label>
              <div className="mt-2 font-semibold">{inv.customer.name}</div>
              {inv.customer.address && <div className="text-sm text-[#57534E]">{inv.customer.address}</div>}
              {inv.customer.email && <div className="text-sm text-[#57534E]">{inv.customer.email}</div>}
            </div>
            <div>
              <Label>Project</Label>
              <div className="mt-2 font-semibold">{inv.customer.project_name || "—"}</div>
              <div className="text-sm text-[#57534E] mt-1">Issued: {inv.created_at?.slice(0, 10)}</div>
            </div>
          </div>

          <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="summary-box p-4">
              <Label>Total Retail</Label>
              <div className="font-heading text-2xl font-extrabold mt-1 tabular">
                {fmt(inv.total_retail)}
              </div>
            </div>
            <div className="summary-box p-4">
              <Label>Discount</Label>
              <div className="font-heading text-2xl font-extrabold mt-1 text-[#C07C5B] tabular">
                {inv.discount_percent.toFixed(2)}%
              </div>
            </div>
            <div className="bg-[#2B4C3B] text-white rounded-md p-4">
              <div className="text-[10px] uppercase tracking-[0.15em] text-white/70 font-bold">
                Agreed Sales Price
              </div>
              <div className="font-heading text-2xl font-extrabold mt-1 tabular">
                {fmt(inv.sales_price)}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-4">
          <div className="bg-white border border-[#E5E0D8] rounded-md p-6">
            <Label>Amount Paid</Label>
            <div className="font-heading text-3xl font-extrabold mt-1 text-[#3F6212] tabular" data-testid="invoice-amount-paid">
              {fmt(inv.amount_paid)}
            </div>
            <Label>Balance Due</Label>
            <div className={`font-heading text-3xl font-extrabold mt-1 tabular ${balance > 0 ? "text-[#991B1B]" : "text-[#3F6212]"}`} data-testid="invoice-balance">
              {fmt(balance)}
            </div>
          </div>

          {balance > 0 && (
            <form
              onSubmit={addPayment}
              data-testid="payment-form"
              className="bg-white border border-[#E5E0D8] rounded-md p-6"
            >
              <h3 className="font-heading text-lg font-bold mb-3 flex items-center gap-2">
                <DollarSign size={16} /> Record Payment
              </h3>
              <input
                type="number"
                min="0"
                step="0.01"
                value={payment}
                onChange={(e) => setPayment(e.target.value)}
                placeholder="Amount"
                className="w-full bg-white border border-[#E5E0D8] rounded-md px-3 py-2 tabular mb-3"
                data-testid="payment-amount-input"
              />
              <button
                data-testid="payment-submit-btn"
                className="w-full bg-[#2B4C3B] hover:bg-[#1F382B] text-white py-2.5 rounded-md font-medium"
              >
                Mark Paid
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

const Label = ({ children }) => (
  <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">{children}</div>
);
