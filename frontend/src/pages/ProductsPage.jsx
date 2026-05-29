import React, { useEffect, useRef, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { Plus, Edit, Trash2, X, Upload, ImageOff } from "lucide-react";
import { toast } from "sonner";
import ProductImage from "../components/ProductImage";

const UNIT_OPTIONS = [
  { value: "each", label: "Each" },
  { value: "sq_ft", label: "Square Foot" },
  { value: "linear_ft", label: "Linear Foot" },
  { value: "hour", label: "Hour" },
];

const emptyForm = {
  name: "",
  description: "",
  category: "",
  unit_type: "each",
  retail_price: 0,
  cost_price: 0,
  active: true,
};

const fmt = (n) =>
  (n || 0).toLocaleString("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 });

export default function ProductsPage() {
  const [products, setProducts] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [pendingImage, setPendingImage] = useState(null); // File to upload after create
  const imageRef = useRef(null);

  const load = async () => {
    const r = await api.get("/products", { params: { active_only: false } });
    setProducts(r.data);
  };
  useEffect(() => {
    load();
  }, []);

  const startNew = () => {
    setEditing(null);
    setForm(emptyForm);
    setPendingImage(null);
    if (imageRef.current) imageRef.current.value = "";
    setShowForm(true);
  };
  const startEdit = (p) => {
    setEditing(p);
    setForm({
      name: p.name,
      description: p.description || "",
      category: p.category,
      unit_type: p.unit_type,
      retail_price: p.retail_price,
      cost_price: p.cost_price || 0,
      active: p.active,
    });
    setPendingImage(null);
    if (imageRef.current) imageRef.current.value = "";
    setShowForm(true);
  };

  const uploadImage = async (productId, file) => {
    const fd = new FormData();
    fd.append("file", file);
    await api.post(`/products/${productId}/image`, fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  };

  const submit = async (e) => {
    e.preventDefault();
    try {
      const body = {
        ...form,
        retail_price: parseFloat(form.retail_price) || 0,
        cost_price: parseFloat(form.cost_price) || 0,
      };
      let productId;
      if (editing) {
        const r = await api.patch(`/products/${editing.id}`, body);
        productId = r.data.id;
      } else {
        const r = await api.post("/products", body);
        productId = r.data.id;
      }
      if (pendingImage) {
        await uploadImage(productId, pendingImage);
      }
      toast.success(editing ? "Product updated" : "Product added");
      setShowForm(false);
      setPendingImage(null);
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const removeImage = async (p) => {
    if (!confirm(`Remove photo from "${p.name}"?`)) return;
    await api.delete(`/products/${p.id}/image`);
    toast.success("Photo removed");
    load();
  };

  const remove = async (p) => {
    if (!confirm(`Delete "${p.name}"?`)) return;
    await api.delete(`/products/${p.id}`);
    toast.success("Deleted");
    load();
  };

  return (
    <div className="space-y-6" data-testid="products-page">
      <div className="flex items-end justify-between flex-wrap gap-4">
        <div>
          <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">Catalog</div>
          <h1 className="font-heading text-4xl font-extrabold mt-1">Products & Services</h1>
          <p className="text-[#57534E] mt-1">Manage the items reps pull into quotes.</p>
        </div>
        <button
          data-testid="add-product-btn"
          onClick={startNew}
          className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium"
        >
          <Plus size={16} /> Add Item
        </button>
      </div>

      <div className="bg-white border border-[#E5E0D8] rounded-md overflow-hidden">
        <table className="w-full tabular text-sm">
          <thead className="text-left text-[#57534E] bg-[#F9F8F6]">
            <tr className="border-b border-[#E5E0D8]">
              <th className="px-6 py-3 font-medium">Photo</th>
              <th className="px-6 py-3 font-medium">Item</th>
              <th className="px-6 py-3 font-medium">Category</th>
              <th className="px-6 py-3 font-medium">Unit</th>
              <th className="px-6 py-3 font-medium text-right">Retail</th>
              <th className="px-6 py-3 font-medium text-right">Cost</th>
              <th className="px-6 py-3 font-medium">Status</th>
              <th className="px-6 py-3"></th>
            </tr>
          </thead>
          <tbody>
            {products.map((p) => (
              <tr key={p.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]">
                <td className="px-6 py-3">
                  <div className="relative group">
                    <ProductImage
                      productId={p.id}
                      hasImage={!!p.image_path}
                      alt={p.name}
                      className="w-14 h-14 rounded-md border border-[#E5E0D8]"
                    />
                    {p.image_path && (
                      <button
                        onClick={() => removeImage(p)}
                        data-testid={`remove-image-${p.id}`}
                        className="absolute -top-1 -right-1 w-5 h-5 bg-[#991B1B] text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center"
                        title="Remove photo"
                      >
                        <ImageOff size={10} />
                      </button>
                    )}
                  </div>
                </td>
                <td className="px-6 py-3">
                  <div className="font-semibold">{p.name}</div>
                  {p.description && <div className="text-xs text-[#57534E]">{p.description}</div>}
                </td>
                <td className="px-6 py-3">{p.category}</td>
                <td className="px-6 py-3 text-[#57534E]">
                  {UNIT_OPTIONS.find((u) => u.value === p.unit_type)?.label}
                </td>
                <td className="px-6 py-3 text-right font-semibold">{fmt(p.retail_price)}</td>
                <td className="px-6 py-3 text-right text-[#57534E]">{fmt(p.cost_price)}</td>
                <td className="px-6 py-3">
                  <span
                    className={`inline-block px-2 py-0.5 rounded-md text-xs font-semibold ${
                      p.active
                        ? "bg-[#E8F0E0] text-[#3F6212]"
                        : "bg-[#F3F0EA] text-[#57534E]"
                    }`}
                  >
                    {p.active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-6 py-3 text-right">
                  <button
                    onClick={() => startEdit(p)}
                    data-testid={`edit-product-${p.id}`}
                    className="p-2 text-[#57534E] hover:bg-[#F3F0EA] rounded"
                  >
                    <Edit size={14} />
                  </button>
                  <button
                    onClick={() => remove(p)}
                    data-testid={`delete-product-${p.id}`}
                    className="p-2 text-[#991B1B] hover:bg-[#FDECEC] rounded"
                  >
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {products.length === 0 && (
              <tr>
                <td colSpan={8} className="px-6 py-10 text-center text-[#57534E]">
                  No products yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && (
        <div
          className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4"
          onClick={() => setShowForm(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={submit}
            data-testid="product-form"
            className="bg-white rounded-md w-full max-w-lg p-6 shadow-lg"
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-heading text-xl font-bold">
                {editing ? "Edit Item" : "Add Item"}
              </h3>
              <button type="button" onClick={() => setShowForm(false)} className="p-1 hover:bg-[#F3F0EA] rounded">
                <X size={18} />
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="md:col-span-2">
                <Label>Name *</Label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" data-testid="product-name-input" />
              </div>
              <div className="md:col-span-2">
                <Label>Description</Label>
                <input value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="input" data-testid="product-desc-input" />
              </div>
              <div>
                <Label>Category *</Label>
                <input required value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className="input" placeholder="Kitchen, Bathroom…" data-testid="product-cat-input" />
              </div>
              <div>
                <Label>Unit Type *</Label>
                <select value={form.unit_type} onChange={(e) => setForm({ ...form, unit_type: e.target.value })} className="input" data-testid="product-unit-input">
                  {UNIT_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <Label>Retail Price *</Label>
                <input required type="number" min="0" step="0.01" value={form.retail_price} onChange={(e) => setForm({ ...form, retail_price: e.target.value })} className="input tabular" data-testid="product-retail-input" />
              </div>
              <div>
                <Label>Cost Price</Label>
                <input type="number" min="0" step="0.01" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} className="input tabular" data-testid="product-cost-input" />
              </div>
              <div className="md:col-span-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={form.active}
                    onChange={(e) => setForm({ ...form, active: e.target.checked })}
                    data-testid="product-active-input"
                  />
                  Active (available in quote builder)
                </label>
              </div>
              <div className="md:col-span-2">
                <Label>Photo (JPG / PNG / WEBP, ≤ 5MB)</Label>
                <div className="flex items-center gap-3">
                  {editing && (
                    <ProductImage
                      productId={editing.id}
                      hasImage={!!editing.image_path}
                      alt={editing.name}
                      className="w-16 h-16 rounded-md border border-[#E5E0D8]"
                    />
                  )}
                  <input
                    ref={imageRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => setPendingImage(e.target.files?.[0] || null)}
                    className="input"
                    data-testid="product-image-input"
                  />
                </div>
                {pendingImage && (
                  <div className="text-xs text-[#57534E] mt-1 flex items-center gap-1">
                    <Upload size={12} /> {pendingImage.name} will be uploaded on save
                  </div>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-6">
              <button type="button" onClick={() => setShowForm(false)} className="bg-[#F3F0EA] hover:bg-[#E5E0D8] px-4 py-2 rounded-md font-medium">
                Cancel
              </button>
              <button data-testid="product-save-btn" type="submit" className="bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md font-medium">
                Save
              </button>
            </div>
          </form>
        </div>
      )}
      <style>{`.input{background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;width:100%;font-size:14px}.input:focus{outline:none;box-shadow:0 0 0 2px rgba(43,76,59,.2);border-color:transparent}`}</style>
    </div>
  );
}

const Label = ({ children }) => (
  <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold block mb-1">
    {children}
  </span>
);
