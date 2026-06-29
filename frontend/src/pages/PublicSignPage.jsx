import React, { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import axios from "axios";
import { API_BASE, formatApiErrorDetail } from "../lib/api";
import SignaturePad from "../components/SignaturePad";
import ProductImage from "../components/ProductImage";
import { PaymentScheduleSummary } from "./QuoteDetailPage";
import { PublicCompanyLogo } from "../components/CompanyLogo";
import { CheckCircle2, Hammer, Lock, AlertCircle } from "lucide-react";
import { toast } from "sonner";

const unitLabel = { each: "ea", sq_ft: "sq ft", linear_ft: "lin ft", hour: "hr" };
const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

// Public client (no auth interceptor)
const pub = axios.create({ baseURL: API_BASE });

export default function PublicSignPage() {
  const { token } = useParams();
  const [quote, setQuote] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [signerName, setSignerName] = useState("");
  const [signatureData, setSignatureData] = useState(null);
  const [agreed, setAgreed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = async () => {
    try {
      const r = await pub.get(`/public/quotes/${token}`);
      setQuote(r.data);
      if (!signerName && r.data?.customer?.name) setSignerName(r.data.customer.name);
    } catch (e) {
      setLoadError(formatApiErrorDetail(e.response?.data?.detail) || "Quote not found");
    }
  };

  useEffect(() => {
    load(); // eslint-disable-next-line
  }, [token]);

  const submit = async () => {
    if (!signerName.trim()) {
      toast.error("Please enter your full legal name");
      return;
    }
    if (!signatureData) {
      toast.error("Please draw your signature");
      return;
    }
    if (!agreed) {
      toast.error("Please confirm you agree to the contract terms");
      return;
    }
    setSubmitting(true);
    try {
      await pub.post(`/public/quotes/${token}/sign`, {
        signer_name: signerName.trim(),
        signature_data_url: signatureData,
      });
      toast.success("Quote signed successfully");
      await load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Could not sign");
    } finally {
      setSubmitting(false);
    }
  };

  if (loadError) {
    return (
      <CenteredCard>
        <AlertCircle size={36} className="text-[#991B1B] mx-auto" />
        <h2 className="font-heading text-2xl font-bold mt-3">Quote unavailable</h2>
        <p className="text-[#57534E] mt-2">{loadError}</p>
      </CenteredCard>
    );
  }
  if (!quote) {
    return <CenteredCard><p className="text-[#57534E]">Loading…</p></CenteredCard>;
  }

  const signed = !!quote.signature;
  const expired = quote.valid_until && new Date(quote.valid_until) < new Date(new Date().toDateString());
  const rejected = quote.status === "rejected";

  return (
    <div className="min-h-screen bg-[#F9F8F6] app-paper" data-testid="public-sign-page">
      {/* Header bar */}
      <header className="bg-white border-b border-[#E5E0D8]">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            {quote.company?.has_logo ? (
              <PublicCompanyLogo
                token={token}
                hasLogo
                className="w-10 h-10 rounded-md border border-[#E5E0D8] bg-white p-0.5"
              />
            ) : (
              <div className="w-10 h-10 rounded-md bg-[#2B4C3B] text-white flex items-center justify-center">
                <Hammer size={18} />
              </div>
            )}
            <div>
              <div className="font-heading font-bold leading-none" data-testid="public-company-name">
                {quote.company?.name || "Your Contractor"}
              </div>
              <div className="text-xs text-[#57534E] mt-1">
                {quote.company?.tagline || "Secure customer quote"}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 text-xs text-[#57534E]">
            <Lock size={14} /> Secure link
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-6">
        {signed && (
          <div
            className="bg-[#E8F0E0] border border-[#3F6212]/30 text-[#3F6212] rounded-md p-4 flex items-start gap-3"
            data-testid="signed-banner"
          >
            <CheckCircle2 size={22} />
            <div>
              <div className="font-heading font-bold">Quote accepted and signed</div>
              <div className="text-sm">
                Signed by <strong>{quote.signature.signer_name}</strong> on{" "}
                {new Date(quote.signature.signed_at).toLocaleString()}.
              </div>
            </div>
          </div>
        )}
        {!signed && expired && (
          <div className="bg-[#FDECEC] border border-[#991B1B]/30 text-[#991B1B] rounded-md p-4">
            This quote expired on {quote.valid_until}. Please contact your project consultant for an
            updated proposal.
          </div>
        )}
        {rejected && (
          <div className="bg-[#FDECEC] border border-[#991B1B]/30 text-[#991B1B] rounded-md p-4">
            This quote is no longer available.
          </div>
        )}

        {/* Quote sheet */}
        <section className="bg-white border border-[#E5E0D8] rounded-md p-6 lg:p-10">
          <div className="flex items-start justify-between flex-wrap gap-4">
            <div className="flex items-start gap-4">
              {quote.company?.has_logo && (
                <PublicCompanyLogo
                  token={token}
                  hasLogo
                  className="w-20 h-20 rounded-md border border-[#E5E0D8] p-1 bg-white shrink-0"
                />
              )}
              <div>
                <div className="font-heading text-2xl font-extrabold text-[#2B4C3B]">
                  {quote.company?.name || "Your Contractor"}
                </div>
                {quote.company?.tagline && (
                  <div className="text-sm text-[#57534E]">{quote.company.tagline}</div>
                )}
                <div className="text-xs text-[#57534E] mt-2 leading-relaxed">
                  {quote.company?.address && <div>{quote.company.address}</div>}
                  <div className="flex flex-wrap gap-x-3">
                    {quote.company?.phone && <span>{quote.company.phone}</span>}
                    {quote.company?.email && <span>{quote.company.email}</span>}
                    {quote.company?.website && <span>{quote.company.website}</span>}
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
                <span className="font-mono">{quote.quote_number}</span>
              </div>
              <div>Issued: {quote.created_at.slice(0, 10)}</div>
              {quote.valid_until && <div>Valid until: {quote.valid_until}</div>}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mt-8">
            <div>
              <Label>Prepared For</Label>
              <div className="mt-2 font-semibold">{quote.customer.name}</div>
              {quote.customer.address && (
                <div className="text-sm text-[#57534E]">{quote.customer.address}</div>
              )}
              {quote.customer.email && (
                <div className="text-sm text-[#57534E]">{quote.customer.email}</div>
              )}
              {quote.customer.phone && (
                <div className="text-sm text-[#57534E]">{quote.customer.phone}</div>
              )}
            </div>
            <div>
              <Label>Project</Label>
              <div className="mt-2 font-semibold">{quote.customer.project_name || "—"}</div>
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
                {quote.line_items.map((li, i) => (
                  <tr key={i} className="border-t border-[#E5E0D8]">
                    <td className="py-2 pr-2 text-[#57534E]">{i + 1}</td>
                    <td className="py-2 pr-2">
                      {/* Public view does not have admin auth for product images, so just show empty box */}
                      <ProductImage
                        productId={li.product_id}
                        hasImage={false}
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
              <Label>Total Retail Price</Label>
              <div className="font-heading text-2xl font-extrabold mt-1 tabular">
                {fmt(quote.total_retail)}
              </div>
            </div>
            <div className="summary-box p-4">
              <Label>Discount</Label>
              <div className="font-heading text-2xl font-extrabold mt-1 text-[#C07C5B] tabular">
                {quote.discount_percent.toFixed(2)}%
              </div>
              <div className="text-xs text-[#57534E] mt-1">
                You save {fmt(quote.total_retail - quote.sales_price)}
              </div>
            </div>
            <div className="bg-[#2B4C3B] text-white rounded-md p-4">
              <div className="text-[10px] uppercase tracking-[0.15em] text-white/70 font-bold">
                Agreed Sales Price
              </div>
              <div className="font-heading text-2xl font-extrabold mt-1 tabular">
                {fmt(quote.sales_price)}
              </div>
            </div>
          </div>

          {quote.notes && (
            <div className="mt-8">
              <h3 className="font-heading text-xl font-bold border-b border-[#E5E0D8] pb-2">Notes</h3>
              <p className="mt-3 text-sm text-[#1C1917] whitespace-pre-line">{quote.notes}</p>
            </div>
          )}

          {quote.payment_schedule && quote.payment_schedule.length > 0 && (
            <div className="mt-8">
              <h3 className="font-heading text-xl font-bold border-b border-[#E5E0D8] pb-2">
                Payment Schedule
              </h3>
              <PaymentScheduleSummary schedule={quote.payment_schedule} salesPrice={quote.sales_price} />
            </div>
          )}
        </section>

        {/* Sign block */}
        {!signed && !rejected && !expired && (
          <section className="bg-white border border-[#E5E0D8] rounded-md p-6 lg:p-8" data-testid="sign-section">
            <h2 className="font-heading text-2xl font-bold">Sign to Accept</h2>
            <p className="text-sm text-[#57534E] mt-1">
              Your e-signature below has the same legal effect as a handwritten signature and
              binds you to the agreed sales price and the contract terms.
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <Label>Your Full Legal Name *</Label>
                <input
                  value={signerName}
                  onChange={(e) => setSignerName(e.target.value)}
                  className="input"
                  data-testid="signer-name-input"
                />
              </div>
              <div>
                <Label>Signature *</Label>
                <SignaturePad onChange={setSignatureData} testId="customer-signature-pad" />
              </div>
              <label className="flex items-start gap-2 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  checked={agreed}
                  onChange={(e) => setAgreed(e.target.checked)}
                  data-testid="agree-checkbox"
                  className="mt-0.5"
                />
                <span>
                  I have reviewed the scope of work and the agreed sales price of{" "}
                  <strong>{fmt(quote.sales_price)}</strong> and I agree to the attached contract
                  terms.
                </span>
              </label>
              <button
                onClick={submit}
                disabled={submitting}
                data-testid="submit-signature-btn"
                className="bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-6 py-3 rounded-md font-medium disabled:opacity-50"
              >
                {submitting ? "Submitting…" : "Sign & Accept Quote"}
              </button>
            </div>
          </section>
        )}

        {/* Signed signature display */}
        {signed && (
          <section className="bg-white border border-[#E5E0D8] rounded-md p-6 lg:p-8">
            <h2 className="font-heading text-2xl font-bold">Signature on File</h2>
            <div className="mt-4 border border-[#E5E0D8] rounded-md p-4 bg-[#F9F8F6] inline-block">
              <img
                src={`${API_BASE}/public/quotes/${token}/signature.png`}
                alt="Customer signature"
                className="h-24"
                data-testid="signature-image"
              />
            </div>
            <div className="text-xs text-[#57534E] mt-2">
              Signed by <strong>{quote.signature.signer_name}</strong> ·{" "}
              {new Date(quote.signature.signed_at).toLocaleString()}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}

const Label = ({ children }) => (
  <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">{children}</div>
);

const CenteredCard = ({ children }) => (
  <div className="min-h-screen flex items-center justify-center bg-[#F9F8F6] app-paper p-6">
    <div className="max-w-md w-full bg-white border border-[#E5E0D8] rounded-md p-8 text-center">
      {children}
    </div>
  </div>
);
