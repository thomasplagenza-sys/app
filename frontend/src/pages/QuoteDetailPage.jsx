import React, { useEffect, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api, { API_BASE, formatApiErrorDetail } from "../lib/api";
import { Download, Edit, Send, CheckCircle2, XCircle, Receipt, Eye, Link2, PenLine, RotateCcw, X, Mail, Activity } from "lucide-react";
import { toast } from "sonner";
import { StatusBadge } from "./DashboardPage";
import ProductImage from "../components/ProductImage";
import SignaturePad from "../components/SignaturePad";
import QuoteTimeline from "../components/QuoteTimeline";
import { CompanyLogo } from "../components/CompanyLogo";

const unitLabel = { each: "ea", sq_ft: "sq ft", linear_ft: "lin ft", hour: "hr" };
const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export default function QuoteDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [q, setQ] = useState(null);
  const [company, setCompany] = useState(null);
  const [loading, setLoading] = useState(true);
  const [signOpen, setSignOpen] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const [r, c] = await Promise.all([
        api.get(`/quotes/${id}`),
        api.get("/company").catch(() => ({ data: null })),
      ]);
      setQ(r.data);
      setCompany(c.data);
    } catch {
      toast.error("Could not load quote");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load(); // eslint-disable-next-line
  }, [id]);

  const setStatus = async (status) => {
    await api.post(`/quotes/${id}/status`, { status });
    toast.success(`Marked ${status}`);
    load();
  };

  const downloadPdf = async () => {
    try {
      const token = localStorage.getItem("access_token");
      const url = `${API_BASE}/quotes/${id}/pdf?auth=${encodeURIComponent(token)}`;
      window.open(url, "_blank");
    } catch (e) {
      toast.error("PDF failed");
    }
  };

  const createInvoice = async () => {
    try {
      const r = await api.post(`/quotes/${id}/invoice`);
      toast.success("Invoice created");
      navigate(`/invoices/${r.data.id}`);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const signingUrl = q?.signing_token
    ? `${window.location.origin}/sign/${q.signing_token}`
    : null;

  const copyLink = async () => {
    if (!signingUrl) return;
    try {
      await navigator.clipboard.writeText(signingUrl);
      toast.success("Signing link copied to clipboard");
    } catch {
      window.prompt("Copy this signing link:", signingUrl);
    }
  };

  const rotateLink = async () => {
    if (!confirm("Generate a new signing link? The current link will stop working.")) return;
    try {
      await api.post(`/quotes/${id}/rotate-signing-token`);
      toast.success("New signing link generated");
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const emailToCustomer = async () => {
    const overrideEmail = q.customer?.email
      ? null
      : prompt("Customer doesn't have an email on file. Enter one to send the quote:");
    if (overrideEmail === "") return;
    try {
      const r = await api.post(`/quotes/${id}/send-to-customer`, {
        app_url: window.location.origin,
        override_email: overrideEmail || undefined,
      });
      toast.success(`Quote emailed to ${r.data.recipient}`);
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed to send email");
      load();
    }
  };

  if (loading || !q) {
    return (
      <div className="text-center py-20 text-[#57534E]" data-testid="quote-detail-loading">
        Loading…
      </div>
    );
  }

  return (
    <div className="space-y-6" data-testid="quote-detail-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="flex items-center gap-3">
            <span className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Quote
            </span>
            <StatusBadge status={q.status} />
          </div>
          <h1 className="font-heading text-4xl font-extrabold mt-1 font-mono">
            {q.quote_number}
          </h1>
          <p className="text-[#57534E] mt-1">
            Customer view — itemized prices intentionally hidden.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link
            to={`/quotes/${id}/edit`}
            data-testid="edit-quote-btn"
            className="inline-flex items-center gap-2 bg-[#F3F0EA] hover:bg-[#E5E0D8] text-[#1C1917] px-4 py-2 rounded-md font-medium"
          >
            <Edit size={16} /> Edit
          </Link>
          <button
            onClick={downloadPdf}
            data-testid="download-pdf-btn"
            className="inline-flex items-center gap-2 bg-[#C07C5B] hover:bg-[#A86A4C] text-white px-4 py-2 rounded-md font-medium"
          >
            <Download size={16} /> Quote + Contract PDF
          </button>
          {!q.signature && q.status !== "rejected" && (
            <>
              <button
                onClick={emailToCustomer}
                data-testid="email-customer-btn"
                className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md font-medium"
              >
                <Mail size={16} /> Email to Customer
              </button>
              <button
                onClick={copyLink}
                data-testid="copy-signing-link-btn"
                className="inline-flex items-center gap-2 bg-white border border-[#E5E0D8] hover:bg-[#F3F0EA] text-[#1C1917] px-4 py-2 rounded-md font-medium"
              >
                <Link2 size={16} /> Copy Signing Link
              </button>
              <button
                onClick={() => setSignOpen(true)}
                data-testid="open-sign-modal-btn"
                className="inline-flex items-center gap-2 bg-white border border-[#E5E0D8] hover:bg-[#F3F0EA] text-[#1C1917] px-4 py-2 rounded-md font-medium"
              >
                <PenLine size={16} /> Sign In Person
              </button>
            </>
          )}
          {q.status === "draft" && (
            <button
              data-testid="mark-sent-btn"
              onClick={() => setStatus("sent")}
              className="inline-flex items-center gap-2 bg-white border border-[#E5E0D8] hover:bg-[#F3F0EA] text-[#1C1917] px-4 py-2 rounded-md font-medium"
            >
              <Send size={16} /> Mark Sent
            </button>
          )}
          {q.status === "sent" && (
            <>
              <button
                data-testid="mark-accepted-btn"
                onClick={() => setStatus("accepted")}
                className="inline-flex items-center gap-2 bg-[#3F6212] hover:bg-[#2F4D0E] text-white px-4 py-2 rounded-md font-medium"
              >
                <CheckCircle2 size={16} /> Accepted
              </button>
              <button
                data-testid="mark-rejected-btn"
                onClick={() => setStatus("rejected")}
                className="inline-flex items-center gap-2 bg-white border border-[#E5E0D8] hover:bg-[#FDECEC] text-[#991B1B] px-4 py-2 rounded-md font-medium"
              >
                <XCircle size={16} /> Rejected
              </button>
            </>
          )}
          {q.status === "accepted" && (
            <button
              data-testid="create-invoice-btn"
              onClick={createInvoice}
              className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md font-medium"
            >
              <Receipt size={16} /> Create Invoice
            </button>
          )}
        </div>
      </div>

      {/* Quote sheet (customer view) */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-8 lg:p-10">
        <div className="flex items-start justify-between flex-wrap gap-6">
          <div className="flex items-start gap-4">
            {company?.logo_path && (
              <CompanyLogo
                hasLogo
                className="w-20 h-20 rounded-md border border-[#E5E0D8] p-1 bg-white shrink-0"
              />
            )}
            <div>
              <div className="font-heading text-2xl font-extrabold text-[#2B4C3B]" data-testid="quote-company-name">
                {company?.name || "Your Contractor"}
              </div>
              {company?.tagline && <div className="text-sm text-[#57534E]">{company.tagline}</div>}
              <div className="text-xs text-[#57534E] mt-2 leading-relaxed">
                {company?.address && <div>{company.address}</div>}
                <div className="flex flex-wrap gap-x-3">
                  {company?.phone && <span>{company.phone}</span>}
                  {company?.email && <span>{company.email}</span>}
                  {company?.website && <span>{company.website}</span>}
                </div>
              </div>
            </div>
          </div>
          <div className="text-right text-sm text-[#57534E]">
            <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Project Quote
            </div>
            <div className="mt-1">
              <span className="font-semibold text-[#1C1917]">Quote #</span>{" "}
              <span className="font-mono">{q.quote_number}</span>
            </div>
            <div>Issued: {q.created_at.slice(0, 10)}</div>
            {q.valid_until && <div>Valid until: {q.valid_until}</div>}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Prepared For
            </div>
            <div className="mt-2">
              <div className="font-semibold">{q.customer.name}</div>
              {q.customer.address && (
                <div className="text-sm text-[#57534E]">{q.customer.address}</div>
              )}
              {q.customer.email && (
                <div className="text-sm text-[#57534E]">{q.customer.email}</div>
              )}
              {q.customer.phone && (
                <div className="text-sm text-[#57534E]">{q.customer.phone}</div>
              )}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Project
            </div>
            <div className="mt-2 font-semibold">{q.customer.project_name || "—"}</div>
          </div>
        </div>

        <div className="mt-8">
          <h3 className="font-heading text-xl font-bold border-b border-[#E5E0D8] pb-2">
            Scope of Work
          </h3>
          <table className="w-full text-sm mt-3 tabular">
            <thead>
              <tr className="text-left text-[#57534E]">
                <th className="py-2 pr-2 w-8">#</th>
                <th className="py-2 pr-2 w-20">Photo</th>
                <th className="py-2 pr-2">Description</th>
                <th className="py-2 pr-2">Category</th>
                <th className="py-2 pr-2 text-right">Quantity</th>
              </tr>
            </thead>
            <tbody>
              {q.line_items.map((li, i) => (
                <tr key={i} className="border-t border-[#E5E0D8]">
                  <td className="py-2 pr-2 text-[#57534E]">{i + 1}</td>
                  <td className="py-2 pr-2">
                    <ProductImage
                      productId={li.product_id}
                      hasImage={!!li.image_path}
                      imageId={li.image_id || undefined}
                      alt={li.name}
                      className="w-14 h-14 rounded-md border border-[#E5E0D8]"
                    />
                  </td>
                  <td className="py-2 pr-2">
                    <div className="font-medium">{li.name}</div>
                    {(li.image_caption || li.description) && (
                      <div className="text-xs text-[#57534E]">{li.image_caption || li.description}</div>
                    )}
                  </td>
                  <td className="py-2 pr-2">
                    <span className="text-xs text-[#C07C5B] font-semibold uppercase tracking-wide">
                      {li.category}
                    </span>
                  </td>
                  <td className="py-2 pr-2 text-right">
                    {li.quantity} {unitLabel[li.unit_type]}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="summary-box p-4">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Total Retail Price
            </div>
            <div
              className="font-heading text-2xl font-extrabold mt-1 tabular"
              data-testid="preview-total-retail"
            >
              {fmt(q.total_retail)}
            </div>
          </div>
          <div className="summary-box p-4">
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
              Discount
            </div>
            <div
              className="font-heading text-2xl font-extrabold mt-1 text-[#C07C5B] tabular"
              data-testid="preview-discount"
            >
              {q.discount_percent.toFixed(2)}%
            </div>
            <div className="text-xs text-[#57534E] mt-1">
              − {fmt(q.total_retail - q.sales_price)}
            </div>
          </div>
          <div className="bg-[#2B4C3B] text-white rounded-md p-4">
            <div className="text-[10px] uppercase tracking-[0.15em] text-white/70 font-bold">
              Agreed Sales Price
            </div>
            <div
              className="font-heading text-2xl font-extrabold mt-1 tabular"
              data-testid="preview-sales-price"
            >
              {fmt(q.sales_price)}
            </div>
          </div>
        </div>

        {q.notes && (
          <div className="mt-8">
            <h3 className="font-heading text-xl font-bold border-b border-[#E5E0D8] pb-2">
              Notes
            </h3>
            <p className="mt-3 text-sm text-[#1C1917] whitespace-pre-line">{q.notes}</p>
          </div>
        )}

        {q.payment_schedule && q.payment_schedule.length > 0 && (
          <div className="mt-8">
            <h3 className="font-heading text-xl font-bold border-b border-[#E5E0D8] pb-2">
              Payment Schedule
            </h3>
            <PaymentScheduleSummary schedule={q.payment_schedule} salesPrice={q.sales_price} />
          </div>
        )}

        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-6 text-sm">
          <div>
            {q.signature ? (
              <div className="h-20 flex items-end">
                <img
                  src={`${API_BASE}/quotes/${id}/signature.png?auth=${encodeURIComponent(localStorage.getItem("access_token") || "")}`}
                  alt="Customer signature"
                  className="h-16 max-w-full object-contain border-b border-[#1C1917] pb-1"
                  data-testid="quote-signature-image"
                />
              </div>
            ) : (
              <div className="border-b border-[#1C1917] h-10" />
            )}
            <div className="text-[#57534E] mt-1">
              {q.signature ? (
                <>
                  <span className="font-semibold text-[#1C1917]">{q.signature.signer_name}</span>{" "}
                  · {new Date(q.signature.signed_at).toLocaleString()}
                </>
              ) : (
                "Customer Signature & Date"
              )}
            </div>
          </div>
          <div>
            <div className="border-b border-[#1C1917] h-10" />
            <div className="text-[#57534E] mt-1">Authorized Representative & Date</div>
          </div>
        </div>

        {!q.signature && q.status !== "rejected" && signingUrl && (
          <div className="mt-8 bg-[#F9F8F6] border border-[#E5E0D8] rounded-md p-4 flex flex-wrap items-center gap-3">
            <Link2 size={16} className="text-[#2B4C3B] shrink-0" />
            <div className="flex-1 min-w-0">
              <div className="text-xs font-bold uppercase tracking-[0.15em] text-[#57534E]">
                Customer Signing Link
              </div>
              <div className="font-mono text-sm text-[#1C1917] truncate" data-testid="signing-link">
                {signingUrl}
              </div>
            </div>
            <button
              onClick={copyLink}
              className="text-sm bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-3 py-1.5 rounded-md font-medium"
              data-testid="copy-signing-link-inline"
            >
              Copy
            </button>
            <button
              onClick={rotateLink}
              title="Rotate the signing link"
              className="text-sm bg-white border border-[#E5E0D8] hover:bg-[#F3F0EA] text-[#1C1917] px-3 py-1.5 rounded-md font-medium inline-flex items-center gap-1"
              data-testid="rotate-signing-link"
            >
              <RotateCcw size={12} /> Rotate
            </button>
          </div>
        )}

        <div className="mt-8 text-xs text-[#57534E] flex items-center gap-2">
          <Eye size={12} /> Note for internal users: itemized prices are intentionally hidden on
          this quote sheet and the generated PDF.
        </div>
      </div>

      {/* Activity timeline */}
      <div className="bg-white border border-[#E5E0D8] rounded-md p-6 lg:p-8">
        <div className="flex items-center gap-2">
          <Activity size={18} className="text-[#2B4C3B]" />
          <h2 className="font-heading text-xl font-bold">Activity Timeline</h2>
        </div>
        <p className="text-xs text-[#57534E] mt-1">
          Audit log of everything that's happened with this quote — visible only to internal users.
        </p>
        <div className="mt-4">
          <QuoteTimeline events={q.events || []} />
        </div>
      </div>

      {signOpen && (
        <InPersonSignModal
          quote={q}
          onClose={() => setSignOpen(false)}
          onSigned={() => {
            setSignOpen(false);
            load();
          }}
        />
      )}
    </div>
  );
}

export function PaymentScheduleSummary({ schedule, salesPrice }) {
  const sorted = [...(schedule || [])].sort((a, b) => (a.order || 0) - (b.order || 0));
  const totalPct = sorted.reduce((s, m) => s + (parseFloat(m.percent) || 0), 0);
  const dollars = (pct) => ((parseFloat(pct) || 0) / 100) * (salesPrice || 0);
  const fmtAmt = (n) =>
    (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });
  return (
    <div className="mt-3" data-testid="payment-schedule-summary">
      <table className="w-full text-sm tabular">
        <thead>
          <tr className="text-left text-[#57534E]">
            <th className="py-2 pr-2 w-8">#</th>
            <th className="py-2 pr-2">Milestone</th>
            <th className="py-2 pr-2">Due</th>
            <th className="py-2 pr-2 text-right">%</th>
            <th className="py-2 pr-2 text-right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((m, i) => (
            <tr key={m.id || i} className="border-t border-[#E5E0D8]">
              <td className="py-2 pr-2 text-[#57534E]">{i + 1}</td>
              <td className="py-2 pr-2 font-medium">{m.label}</td>
              <td className="py-2 pr-2 text-[#57534E]">{m.due_label || "—"}</td>
              <td className="py-2 pr-2 text-right">{(parseFloat(m.percent) || 0).toFixed(2)}%</td>
              <td className="py-2 pr-2 text-right font-semibold">{fmtAmt(dollars(m.percent))}</td>
            </tr>
          ))}
          <tr className="border-t-2 border-[#2B4C3B] bg-[#F3F0EA]">
            <td colSpan={2} className="py-2 pr-2 font-bold">Total</td>
            <td className="py-2 pr-2"></td>
            <td className="py-2 pr-2 text-right font-bold">{totalPct.toFixed(2)}%</td>
            <td className="py-2 pr-2 text-right font-bold">{fmtAmt(dollars(totalPct))}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function InPersonSignModal({ quote, onClose, onSigned }) {
  const [signerName, setSignerName] = useState(quote.customer?.name || "");
  const [signatureData, setSignatureData] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const submit = async () => {
    if (!signerName.trim()) return toast.error("Enter the customer's name");
    if (!signatureData) return toast.error("Customer must sign");
    if (!agreed) return toast.error("Customer must confirm agreement");
    setSubmitting(true);
    try {
      // Re-use the same public signing endpoint via the signing_token
      await fetch(`${API_BASE}/public/quotes/${quote.signing_token}/sign`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ signer_name: signerName.trim(), signature_data_url: signatureData }),
      }).then(async (r) => {
        if (!r.ok) {
          const d = await r.json().catch(() => ({}));
          throw new Error(d.detail || "Failed");
        }
      });
      toast.success("Quote signed");
      onSigned();
    } catch (e) {
      toast.error(typeof e.message === "string" ? e.message : "Failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white rounded-md w-full max-w-xl p-6 shadow-lg"
        data-testid="in-person-sign-modal"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-heading text-2xl font-bold">In-Person Signature</h3>
          <button onClick={onClose} className="p-1 hover:bg-[#F3F0EA] rounded">
            <X size={18} />
          </button>
        </div>
        <p className="text-sm text-[#57534E]">
          Hand the device to the customer to sign. Sales price:{" "}
          <strong>{fmt(quote.sales_price)}</strong>
        </p>
        <div className="mt-4 space-y-3">
          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold mb-1">
              Customer Full Legal Name
            </div>
            <input
              value={signerName}
              onChange={(e) => setSignerName(e.target.value)}
              className="bg-white border border-[#E5E0D8] rounded-md px-3 py-2 w-full"
              data-testid="in-person-signer-name"
            />
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold mb-1">
              Signature
            </div>
            <SignaturePad onChange={setSignatureData} testId="in-person-signature-pad" />
          </div>
          <label className="flex items-start gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={agreed}
              onChange={(e) => setAgreed(e.target.checked)}
              data-testid="in-person-agree"
              className="mt-0.5"
            />
            <span>
              Customer confirms agreement with the scope and the agreed sales price of{" "}
              <strong>{fmt(quote.sales_price)}</strong> and the attached contract terms.
            </span>
          </label>
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <button
            onClick={onClose}
            className="bg-[#F3F0EA] hover:bg-[#E5E0D8] px-4 py-2 rounded-md font-medium"
          >
            Cancel
          </button>
          <button
            onClick={submit}
            disabled={submitting}
            data-testid="in-person-submit-btn"
            className="bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2 rounded-md font-medium disabled:opacity-50"
          >
            {submitting ? "Submitting…" : "Sign & Accept"}
          </button>
        </div>
      </div>
    </div>
  );
}
