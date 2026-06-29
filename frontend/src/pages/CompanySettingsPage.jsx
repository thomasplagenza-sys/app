import React, { useEffect, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { Building2, Save } from "lucide-react";
import { toast } from "sonner";

const emptyForm = {
  name: "",
  address: "",
  phone: "",
  email: "",
  website: "",
  tagline: "",
};

export default function CompanySettingsPage() {
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.get("/company");
      setForm({
        name: r.data.name || "",
        address: r.data.address || "",
        phone: r.data.phone || "",
        email: r.data.email || "",
        website: r.data.website || "",
        tagline: r.data.tagline || "",
      });
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    load();
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch("/company", form);
      toast.success("Company info updated");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="text-center py-20 text-[#57534E]">Loading…</div>;

  return (
    <div className="space-y-6" data-testid="company-settings-page">
      <div>
        <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
          Company
        </div>
        <h1 className="font-heading text-4xl font-extrabold mt-1">Company Settings</h1>
        <p className="text-[#57534E] mt-1">
          This information appears on every quote sheet, PDF, signing page, and email sent to your customers.
        </p>
      </div>

      <form
        onSubmit={submit}
        data-testid="company-form"
        className="bg-white border border-[#E5E0D8] rounded-md p-6 lg:p-8 max-w-3xl"
      >
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-md bg-[#2B4C3B] text-white flex items-center justify-center">
            <Building2 size={20} />
          </div>
          <div>
            <div className="font-heading text-xl font-bold">Brand & Contact</div>
            <p className="text-xs text-[#57534E]">Shown to customers — make it match your printed letterhead.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <Label>Company Name *</Label>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="input" data-testid="company-name-input" />
          </div>
          <div className="md:col-span-2">
            <Label>Tagline</Label>
            <input value={form.tagline} onChange={(e) => setForm({ ...form, tagline: e.target.value })} placeholder="Kitchen, Bath & Whole-Home Renovations" className="input" data-testid="company-tagline-input" />
          </div>
          <div className="md:col-span-2">
            <Label>Address</Label>
            <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="input" data-testid="company-address-input" />
          </div>
          <div>
            <Label>Phone</Label>
            <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className="input" data-testid="company-phone-input" />
          </div>
          <div>
            <Label>Public Email</Label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="input" data-testid="company-email-input" />
          </div>
          <div className="md:col-span-2">
            <Label>Website</Label>
            <input value={form.website} onChange={(e) => setForm({ ...form, website: e.target.value })} placeholder="https://yourcompany.com" className="input" data-testid="company-website-input" />
          </div>
        </div>

        <div className="flex justify-end mt-6">
          <button
            data-testid="company-save-btn"
            disabled={saving}
            className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium disabled:opacity-60"
          >
            <Save size={16} /> {saving ? "Saving…" : "Save Changes"}
          </button>
        </div>
      </form>

      <style>{`.input{background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;width:100%;font-size:14px}.input:focus{outline:none;box-shadow:0 0 0 2px rgba(43,76,59,.2);border-color:transparent}`}</style>
    </div>
  );
}

const Label = ({ children }) => (
  <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold block mb-1">
    {children}
  </span>
);
