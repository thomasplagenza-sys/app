import React, { useEffect, useRef, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import { Upload, Trash2, ScrollText, FileText } from "lucide-react";
import { toast } from "sonner";

export default function ContractsPage() {
  const [templates, setTemplates] = useState([]);
  const [name, setName] = useState("");
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    const r = await api.get("/contract-templates");
    setTemplates(r.data);
  };
  useEffect(() => {
    load();
  }, []);

  const onUpload = async (e) => {
    e.preventDefault();
    const file = fileRef.current?.files?.[0];
    if (!file) {
      toast.error("Choose a PDF file");
      return;
    }
    if (!name.trim()) {
      toast.error("Template name is required");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      await api.post(`/contract-templates?name=${encodeURIComponent(name)}`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      toast.success("Template uploaded");
      setName("");
      if (fileRef.current) fileRef.current.value = "";
      load();
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const remove = async (t) => {
    if (!confirm(`Delete "${t.name}"?`)) return;
    await api.delete(`/contract-templates/${t.id}`);
    toast.success("Deleted");
    load();
  };

  return (
    <div className="space-y-6" data-testid="contracts-page">
      <div>
        <div className="text-xs uppercase tracking-[0.15em] text-[#57534E] font-bold">
          Documents
        </div>
        <h1 className="font-heading text-4xl font-extrabold mt-1">Contract Templates</h1>
        <p className="text-[#57534E] mt-1">
          Upload your own PDF contracts. When a quote uses a template, the PDF appends after the
          quote sheet. Otherwise our default terms are used.
        </p>
      </div>

      <form
        onSubmit={onUpload}
        data-testid="contract-upload-form"
        className="bg-white border border-[#E5E0D8] rounded-md p-6"
      >
        <h3 className="font-heading text-xl font-bold mb-4 flex items-center gap-2">
          <Upload size={18} /> Upload PDF Template
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
          <div className="md:col-span-1">
            <Label>Template name</Label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Master Service Agreement"
              className="input"
              data-testid="contract-name-input"
            />
          </div>
          <div className="md:col-span-1">
            <Label>PDF file</Label>
            <input
              type="file"
              accept="application/pdf"
              ref={fileRef}
              className="input"
              data-testid="contract-file-input"
            />
          </div>
          <button
            data-testid="contract-upload-btn"
            disabled={uploading}
            className="bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-5 py-2.5 rounded-md font-medium"
          >
            {uploading ? "Uploading…" : "Upload"}
          </button>
        </div>
      </form>

      <div className="bg-white border border-[#E5E0D8] rounded-md">
        <div className="px-6 py-4 border-b border-[#E5E0D8]">
          <h3 className="font-heading text-xl font-bold flex items-center gap-2">
            <ScrollText size={18} /> Uploaded Templates
          </h3>
        </div>
        {templates.length === 0 ? (
          <div className="px-6 py-12 text-center text-[#57534E]">
            No templates uploaded yet — quotes will use the built-in default terms.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-[#57534E]">
              <tr className="border-b border-[#E5E0D8]">
                <th className="px-6 py-3 font-medium">Name</th>
                <th className="px-6 py-3 font-medium">Size</th>
                <th className="px-6 py-3 font-medium">Uploaded</th>
                <th className="px-6 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {templates.map((t) => (
                <tr key={t.id} className="border-b border-[#E5E0D8] last:border-b-0 hover:bg-[#F9F8F6]">
                  <td className="px-6 py-3 font-semibold flex items-center gap-2">
                    <FileText size={14} className="text-[#C07C5B]" /> {t.name}
                  </td>
                  <td className="px-6 py-3 text-[#57534E] tabular">
                    {(t.size / 1024).toFixed(1)} KB
                  </td>
                  <td className="px-6 py-3 text-[#57534E]">{t.created_at?.slice(0, 10)}</td>
                  <td className="px-6 py-3 text-right">
                    <button
                      onClick={() => remove(t)}
                      data-testid={`delete-template-${t.id}`}
                      className="p-2 text-[#991B1B] hover:bg-[#FDECEC] rounded"
                    >
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      <style>{`.input{background:#fff;border:1px solid var(--border);border-radius:6px;padding:8px 10px;width:100%;font-size:14px}.input:focus{outline:none;box-shadow:0 0 0 2px rgba(43,76,59,.2);border-color:transparent}`}</style>
    </div>
  );
}

const Label = ({ children }) => (
  <span className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold block mb-1">
    {children}
  </span>
);
