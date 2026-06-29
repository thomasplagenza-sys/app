import React, { useEffect, useRef, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { Building2, Save, Upload, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { CompanyLogo } from "../components/CompanyLogo";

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
  const [hasLogo, setHasLogo] = useState(false);
  const [logoVersion, setLogoVersion] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoRef = useRef(null);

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
      setHasLogo(!!r.data.logo_path);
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

  const uploadLogo = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      toast.error("Logo must be JPG, PNG, or WEBP");
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      toast.error("Logo must be 3MB or smaller");
      return;
    }
    setUploadingLogo(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await api.post("/company/logo", fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setHasLogo(true);
      setLogoVersion((v) => v + 1);
      toast.success("Logo uploaded");
    } catch (err) {
      toast.error(formatApiErrorDetail(err.response?.data?.detail) || "Upload failed");
    } finally {
      setUploadingLogo(false);
      if (logoRef.current) logoRef.current.value = "";
    }
  };

  const removeLogo = async () => {
    if (!confirm("Remove company logo?")) return;
    try {
      await api.delete("/company/logo");
      setHasLogo(false);
      setLogoVersion((v) => v + 1);
      toast.success("Logo removed");
    } catch (e) {
      toast.error("Failed");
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

      <div className="bg-white border border-[#E5E0D8] rounded-md p-6 lg:p-8 max-w-3xl">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-md bg-[#2B4C3B] text-white flex items-center justify-center">
            <Upload size={20} />
          </div>
          <div>
            <div className="font-heading text-xl font-bold">Logo</div>
            <p className="text-xs text-[#57534E]">Appears on every quote, PDF, signing page, and email. JPG/PNG/WEBP, ≤ 3MB.</p>
          </div>
        </div>
        <div className="flex items-center gap-6 flex-wrap">
          <div key={logoVersion} className="w-32 h-32 border border-[#E5E0D8] rounded-md bg-[#F9F8F6] flex items-center justify-center overflow-hidden">
            <CompanyLogo hasLogo={hasLogo} className="max-w-full max-h-full" iconSize={32} />
          </div>
          <div className="flex flex-col gap-2">
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              ref={logoRef}
              onChange={uploadLogo}
              data-testid="company-logo-input"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => logoRef.current?.click()}
              disabled={uploadingLogo}
              data-testid="company-logo-upload-btn"
              className="inline-flex items-center gap-2 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-4 py-2 rounded-md font-medium disabled:opacity-60"
            >
              <Upload size={16} /> {uploadingLogo ? "Uploading…" : hasLogo ? "Replace Logo" : "Upload Logo"}
            </button>
            {hasLogo && (
              <button
                type="button"
                onClick={removeLogo}
                data-testid="company-logo-remove-btn"
                className="inline-flex items-center gap-2 bg-white border border-[#E5E0D8] hover:bg-[#FDECEC] text-[#991B1B] px-4 py-2 rounded-md font-medium"
              >
                <Trash2 size={16} /> Remove Logo
              </button>
            )}
          </div>
        </div>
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
