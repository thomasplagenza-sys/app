import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import api, { formatApiErrorDetail } from "../lib/api";
import { useAuth } from "../lib/auth";
import { Plus, Trash2, Save, Eye, AlertCircle } from "lucide-react";
import { toast } from "sonner";
import ProductImage from "../components/ProductImage";
import PaymentScheduleEditor from "../components/PaymentScheduleEditor";

const DEFAULT_SCHEDULE = [
  { id: "ms-deposit", label: "Deposit on Signing", percent: 30, due_label: "Upon contract signing", order: 1 },
  { id: "ms-progress", label: "Progress Payment", percent: 40, due_label: "At project mid-point", order: 2 },
  { id: "ms-final", label: "Final Payment on Completion", percent: 30, due_label: "Upon substantial completion", order: 3 },
];

const unitLabel = { each: "ea", sq_ft: "sq ft", linear_ft: "lin ft", hour: "hr" };

const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export default function QuoteBuilderPage() {
  const navigate = useNavigate();
  const { id } = useParams();
  const editing = !!id;
  const { user } = useAuth();

  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [caps, setCaps] = useState({ admin: 100, manager: 20, sales_rep: 10 });
  const [activeCat, setActiveCat] = useState("All");
  const [search, setSearch] = useState("");

  const [customer, setCustomer] = useState({ name: "", email: "", phone: "", address: "", project_name: "" });
  const [items, setItems] = useState([]); // {product_id,name,description,category,unit_type,unit_price,quantity}
  const [discount, setDiscount] = useState(0);
  const [notes, setNotes] = useState("");
  const [validUntil, setValidUntil] = useState("");
  const [contractTemplateId, setContractTemplateId] = useState("");
  const [paymentSchedule, setPaymentSchedule] = useState(DEFAULT_SCHEDULE);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    (async () => {
      const [p, c, t, dc] = await Promise.all([
        api.get("/products"),
        api.get("/products/categories"),
        api.get("/contract-templates"),
        api.get("/settings/discount-caps"),
      ]);
      setProducts(p.data);
      setCategories(c.data);
      setTemplates(t.data);
      setCaps(dc.data);
      if (editing) {
        const r = await api.get(`/quotes/${id}`);
        setCustomer(r.data.customer);
        setItems(r.data.line_items);
        setDiscount(r.data.discount_percent);
        setNotes(r.data.notes || "");
        setValidUntil(r.data.valid_until || "");
        setContractTemplateId(r.data.contract_template_id || "");
        if (r.data.payment_schedule && r.data.payment_schedule.length) {
          setPaymentSchedule(r.data.payment_schedule);
        }
      }
    })();
  }, [id, editing]);

  const myCap = caps[user?.role] ?? 0;

  const filtered = useMemo(() => {
    return products.filter((p) => {
      if (activeCat !== "All" && p.category !== activeCat) return false;
      if (search && !`${p.name} ${p.description}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [products, activeCat, search]);

  const totalRetail = items.reduce((s, li) => s + li.unit_price * li.quantity, 0);
  const salesPrice = totalRetail * (1 - discount / 100);
  const overCap = discount > myCap;

  const addItem = (p) => {
    setItems((prev) => {
      const idx = prev.findIndex((x) => x.product_id === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + 1 };
        return next;
      }
      return [
        ...prev,
        {
          product_id: p.id,
          name: p.name,
          description: p.description || "",
          category: p.category,
          unit_type: p.unit_type,
          unit_price: p.retail_price,
          quantity: 1,
          image_path: p.image_path || null,
          image_id: (p.images && p.images[0]?.id) || null,
          image_caption: (p.images && p.images[0]?.caption) || "",
        },
      ];
    });
  };

  const updateItem = (idx, patch) =>
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));

  const removeItem = (idx) => setItems((prev) => prev.filter((_, i) => i !== idx));

  const save = async (afterPath) => {
    if (!customer.name.trim()) {
      toast.error("Customer name is required");
      return;
    }
    if (items.length === 0) {
      toast.error("Add at least one line item");
      return;
    }
    if (overCap) {
      toast.error(`Your role allows max ${myCap}% discount`);
      return;
    }
    setSaving(true);
    try {
      const body = {
        customer,
        line_items: items,
        discount_percent: Number(discount) || 0,
        notes,
        valid_until: validUntil || null,
        contract_template_id: contractTemplateId || null,
        payment_schedule: paymentSchedule,
      };
      const r = editing ? await api.patch(`/quotes/${id}`, body) : await api.post("/quotes", body);
      toast.success(editing ? "Quote updated" : "Quote created");
      navigate(afterPath ? afterPath(r.data.id) : `/quotes/${r.data.id}`);
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Save failed");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6" data-testid="quote-builder-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
            {editing ? "Edit" : "Create"}
          </div>
          <h1 className="font-heading text-4xl font-extrabold mt-1">
            {editing ? "Edit Quote" : "New Quote"}
          </h1>
          <p className="text-[#57534E] mt-1">
            Build your scope, set a discount, and generate the contract — itemized prices stay
            private.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            data-testid="save-draft-btn"
            disabled={saving}
            onClick={() => save()}
            className="inline-flex items-center gap-2 bg-[#F3F0EA] hover:bg-[#E5E0D8] text-[#1C1917] px-4 py-2 rounded-md font-medium"
          >
            <Save size={16} /> Save Draft
          </button>
          <button
            data-testid="save-preview-btn"
            disabled={saving}
            onClick={() => save((qid) => `/quotes/${qid}`)}
            className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md font-medium"
          >
            <Eye size={16} /> {saving ? "Saving…" : "Save & Preview"}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* LEFT: Customer + Catalog */}
        <div className="lg:col-span-2 space-y-6">
          <section className="bg-white border border-[#E5E0D8] rounded-md p-6">
            <h2 className="font-heading text-xl font-bold mb-4">Customer & Project</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Field label="Customer Name *" testid="customer-name">
                <input
                  value={customer.name}
                  onChange={(e) => setCustomer({ ...customer, name: e.target.value })}
                  className="input"
                  data-testid="customer-name-input"
                />
              </Field>
              <Field label="Project Name" testid="project-name">
                <input
                  value={customer.project_name}
                  onChange={(e) => setCustomer({ ...customer, project_name: e.target.value })}
                  className="input"
                  data-testid="project-name-input"
                />
              </Field>
              <Field label="Email">
                <input
                  type="email"
                  value={customer.email}
                  onChange={(e) => setCustomer({ ...customer, email: e.target.value })}
                  className="input"
                  data-testid="customer-email-input"
                />
              </Field>
              <Field label="Phone">
                <input
                  value={customer.phone}
                  onChange={(e) => setCustomer({ ...customer, phone: e.target.value })}
                  className="input"
                  data-testid="customer-phone-input"
                />
              </Field>
              <Field label="Address" className="md:col-span-2">
                <input
                  value={customer.address}
                  onChange={(e) => setCustomer({ ...customer, address: e.target.value })}
                  className="input"
                  data-testid="customer-address-input"
                />
              </Field>
            </div>
          </section>

          <section className="bg-white border border-[#E5E0D8] rounded-md p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-heading text-xl font-bold">Product Catalog</h2>
              <input
                placeholder="Search products…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="input max-w-xs"
                data-testid="product-search-input"
              />
            </div>
            <div className="flex flex-wrap gap-2 mb-4">
              {["All", ...categories].map((c) => (
                <button
                  key={c}
                  data-testid={`category-chip-${c}`}
                  onClick={() => setActiveCat(c)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    activeCat === c
                      ? "bg-[#2B4C3B] text-white"
                      : "bg-[#F3F0EA] text-[#1C1917] hover:bg-[#E5E0D8]"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 max-h-[420px] overflow-y-auto pr-1">
              {filtered.map((p) => (
                <button
                  key={p.id}
                  data-testid={`add-product-${p.id}`}
                  onClick={() => addItem(p)}
                  className="text-left p-3 border border-[#E5E0D8] rounded-md hover:border-[#2B4C3B] hover:shadow-sm transition-all bg-white"
                >
                  <div className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <ProductImage
                        productId={p.id}
                        hasImage={!!p.image_path}
                        alt={p.name}
                        className="w-14 h-14 rounded-md border border-[#E5E0D8]"
                      />
                      {p.images && p.images.length > 1 && (
                        <span className="absolute -top-1 -right-1 bg-[#C07C5B] text-white text-[10px] font-bold rounded-full px-1.5 py-px">
                          +{p.images.length - 1}
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="text-xs text-[#C07C5B] font-semibold uppercase tracking-wide">
                        {p.category}
                      </div>
                      <div className="font-semibold mt-0.5 truncate">{p.name}</div>
                      {p.description && (
                        <div className="text-xs text-[#57534E] mt-0.5 line-clamp-2">
                          {p.description}
                        </div>
                      )}
                      <div className="mt-1 text-xs text-[#57534E] tabular">
                        {fmt(p.retail_price)} / {unitLabel[p.unit_type]}
                      </div>
                    </div>
                    <Plus size={16} className="text-[#2B4C3B] mt-1 shrink-0" />
                  </div>
                </button>
              ))}
              {filtered.length === 0 && (
                <div className="text-sm text-[#57534E] col-span-2 py-8 text-center">
                  No products match your filter.
                </div>
              )}
            </div>
          </section>

          <section className="bg-white border border-[#E5E0D8] rounded-md p-6">
            <h2 className="font-heading text-xl font-bold mb-4">Payment Schedule</h2>
            <PaymentScheduleEditor
              value={paymentSchedule}
              onChange={setPaymentSchedule}
              salesPrice={salesPrice}
            />
          </section>
        </div>

        {/* RIGHT: Quote summary */}
        <div className="space-y-6">
          <section className="bg-white border border-[#E5E0D8] rounded-md p-6 sticky top-6">
            <h2 className="font-heading text-xl font-bold mb-4">Quote Summary</h2>
            <div className="text-xs text-[#57534E] mb-2 uppercase tracking-[0.15em] font-bold">
              Line Items ({items.length})
            </div>

            {items.length === 0 ? (
              <div className="text-sm text-[#57534E] py-6 text-center border border-dashed border-[#E5E0D8] rounded-md">
                Select products from the catalog to build the scope.
              </div>
            ) : (
              <div className="space-y-2 max-h-[320px] overflow-y-auto pr-1">
                {items.map((li, idx) => (
                  <div
                    key={idx}
                    className="border border-[#E5E0D8] rounded-md p-3"
                    data-testid={`line-item-${idx}`}
                  >
                    <div className="flex items-start gap-2">
                      <ProductImage
                        productId={li.product_id}
                        hasImage={!!li.image_path}
                        imageId={li.image_id || undefined}
                        alt={li.name}
                        className="w-10 h-10 rounded-md border border-[#E5E0D8] shrink-0"
                        iconSize={14}
                      />
                      <div className="flex-1 min-w-0">
                        <div className="text-xs text-[#C07C5B] font-semibold uppercase tracking-wide">
                          {li.category}
                        </div>
                        <div className="font-semibold text-sm truncate">{li.name}</div>
                        {li.image_caption && (
                          <div className="text-xs text-[#57534E] mt-0.5 italic line-clamp-2">
                            "{li.image_caption}"
                          </div>
                        )}
                      </div>
                      <button
                        onClick={() => removeItem(idx)}
                        data-testid={`remove-item-${idx}`}
                        className="p-1 text-[#991B1B] hover:bg-[#FDECEC] rounded"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                    {/* Photo picker — appears when the product has more than one gallery image */}
                    {(() => {
                      const product = products.find((p) => p.id === li.product_id);
                      const gallery = product?.images || [];
                      if (gallery.length <= 1) return null;
                      return (
                        <div className="mt-2 pt-2 border-t border-dashed border-[#E5E0D8]">
                          <div className="text-[10px] uppercase tracking-[0.12em] text-[#57534E] font-bold mb-1">
                            Photo on Quote ({gallery.length} options)
                          </div>
                          <div className="flex gap-1 overflow-x-auto pb-1">
                            {gallery.map((img) => {
                              const selected = (li.image_id || gallery[0].id) === img.id;
                              return (
                                <button
                                  key={img.id}
                                  type="button"
                                  onClick={() =>
                                    updateItem(idx, { image_id: img.id, image_caption: img.caption || "" })
                                  }
                                  data-testid={`pick-photo-${idx}-${img.id}`}
                                  title={img.caption || "Untitled"}
                                  className={`shrink-0 rounded-md border-2 overflow-hidden ${
                                    selected ? "border-[#2B4C3B]" : "border-transparent hover:border-[#E5E0D8]"
                                  }`}
                                >
                                  <ProductImage
                                    productId={li.product_id}
                                    hasImage
                                    imageId={img.id}
                                    alt={img.caption || "Photo"}
                                    className="w-10 h-10"
                                  />
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })()}
                    <div className="flex items-center gap-2 mt-2">
                      <input
                        type="number"
                        min="0"
                        step="0.5"
                        value={li.quantity}
                        onChange={(e) =>
                          updateItem(idx, { quantity: Math.max(0, parseFloat(e.target.value) || 0) })
                        }
                        data-testid={`item-qty-${idx}`}
                        className="w-20 input-sm tabular"
                      />
                      <span className="text-xs text-[#57534E]">{unitLabel[li.unit_type]}</span>
                      <span className="text-xs text-[#57534E]">×</span>
                      <input
                        type="number"
                        min="0"
                        step="0.01"
                        value={li.unit_price}
                        onChange={(e) =>
                          updateItem(idx, { unit_price: Math.max(0, parseFloat(e.target.value) || 0) })
                        }
                        data-testid={`item-price-${idx}`}
                        className="w-24 input-sm tabular"
                      />
                      <span className="ml-auto text-sm font-semibold tabular">
                        {fmt(li.unit_price * li.quantity)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-5 pt-4 border-t border-[#E5E0D8] space-y-3">
              <div className="flex items-center justify-between">
                <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
                  Total Retail
                </div>
                <div
                  className="font-heading text-lg font-bold tabular"
                  data-testid="summary-total-retail"
                >
                  {fmt(totalRetail)}
                </div>
              </div>
              <div>
                <label className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
                  Discount % (max {myCap}% for your role)
                </label>
                <div className="flex items-center gap-2 mt-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.5"
                    value={discount}
                    onChange={(e) => setDiscount(parseFloat(e.target.value) || 0)}
                    data-testid="discount-input"
                    className={`input flex-1 tabular ${overCap ? "border-[#991B1B]" : ""}`}
                  />
                  <span className="text-sm font-semibold">%</span>
                </div>
                {overCap && (
                  <div className="flex items-center gap-1.5 mt-2 text-xs text-[#991B1B]">
                    <AlertCircle size={14} /> Exceeds your role cap of {myCap}%.
                  </div>
                )}
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-[#E5E0D8]">
                <div className="text-[10px] uppercase tracking-[0.15em] text-[#C07C5B] font-bold">
                  Sales Price (Agreed)
                </div>
                <div
                  className="font-heading text-2xl font-extrabold text-[#2B4C3B] tabular"
                  data-testid="summary-sales-price"
                >
                  {fmt(salesPrice)}
                </div>
              </div>
              <div className="text-xs text-[#57534E]">
                Customer saves {fmt(totalRetail - salesPrice)}
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-[#E5E0D8] space-y-3">
              <Field label="Valid Until">
                <input
                  type="date"
                  value={validUntil || ""}
                  onChange={(e) => setValidUntil(e.target.value)}
                  className="input"
                  data-testid="valid-until-input"
                />
              </Field>
              <Field label="Contract Template">
                <select
                  value={contractTemplateId || ""}
                  onChange={(e) => setContractTemplateId(e.target.value)}
                  className="input"
                  data-testid="contract-template-select"
                >
                  <option value="">Default Terms (built-in)</option>
                  {templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label="Internal Notes">
                <textarea
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="input"
                  data-testid="quote-notes-input"
                />
              </Field>
            </div>
          </section>
        </div>
      </div>

      <style>{`
        .input { background:#fff; border:1px solid var(--border); border-radius:6px; padding:8px 10px; width:100%; font-size:14px; }
        .input:focus { outline:none; box-shadow:0 0 0 2px rgba(43,76,59,0.2); border-color:transparent; }
        .input-sm { background:#fff; border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-size:13px; }
      `}</style>
    </div>
  );
}

const Field = ({ label, children, className = "" }) => (
  <label className={`block ${className}`}>
    <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">{label}</span>
    <div className="mt-1">{children}</div>
  </label>
);
