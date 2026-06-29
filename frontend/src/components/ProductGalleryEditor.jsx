import React, { useRef, useState } from "react";
import api, { formatApiErrorDetail } from "../lib/api";
import ProductImage from "./ProductImage";
import { Upload, Trash2, Star, GripVertical, Save } from "lucide-react";
import { toast } from "sonner";

/**
 * Gallery editor for a single Product.
 * Props:
 *  - productId
 *  - images: [{id, caption, order}]
 *  - onChange(newImages) — called after every mutation so parent can refresh
 */
export default function ProductGalleryEditor({ productId, images, onChange }) {
  const fileRef = useRef(null);
  const [uploading, setUploading] = useState(false);
  const [pendingCaption, setPendingCaption] = useState("");
  const [editingCaptions, setEditingCaptions] = useState({}); // {imgId: captionText}
  const [version, setVersion] = useState(0);
  const [dragId, setDragId] = useState(null);
  const [dragOverId, setDragOverId] = useState(null);

  const sorted = [...(images || [])].sort((a, b) => (a.order || 0) - (b.order || 0));

  const refreshFromServer = async () => {
    setVersion((v) => v + 1);
    if (onChange) onChange(await fetchImages());
  };

  const fetchImages = async () => {
    try {
      const r = await api.get(`/products`, { params: { active_only: false } });
      const p = r.data.find((x) => x.id === productId);
      return p?.images || [];
    } catch {
      return images;
    }
  };

  const upload = async () => {
    const file = fileRef.current?.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("caption", pendingCaption.trim());
      await api.post(`/products/${productId}/images`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setPendingCaption("");
      if (fileRef.current) fileRef.current.value = "";
      await refreshFromServer();
      toast.success("Photo added");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const saveCaption = async (imgId) => {
    const caption = editingCaptions[imgId];
    if (caption === undefined) return;
    try {
      await api.patch(`/products/${productId}/images/${imgId}`, { caption });
      setEditingCaptions((s) => {
        const n = { ...s };
        delete n[imgId];
        return n;
      });
      await refreshFromServer();
      toast.success("Caption saved");
    } catch (e) {
      toast.error(formatApiErrorDetail(e.response?.data?.detail) || "Failed");
    }
  };

  const move = async (idx, dir) => {
    const target = sorted[idx];
    const swap = sorted[idx + dir];
    if (!target || !swap) return;
    try {
      await api.patch(`/products/${productId}/images/${target.id}`, { order: swap.order });
      await api.patch(`/products/${productId}/images/${swap.id}`, { order: target.order });
      await refreshFromServer();
    } catch (e) {
      toast.error("Reorder failed");
    }
  };

  const reorderTo = async (sourceId, targetId) => {
    if (sourceId === targetId) return;
    // Build the new list, dropping `source` before `target`.
    const next = [...sorted];
    const srcIdx = next.findIndex((x) => x.id === sourceId);
    if (srcIdx === -1) return;
    const [moved] = next.splice(srcIdx, 1);
    const tgtIdx = next.findIndex((x) => x.id === targetId);
    next.splice(tgtIdx === -1 ? next.length : tgtIdx, 0, moved);
    try {
      // Persist new order — sequentially so we don't race
      for (let i = 0; i < next.length; i++) {
        await api.patch(`/products/${productId}/images/${next[i].id}`, { order: i + 1 });
      }
      await refreshFromServer();
    } catch (e) {
      toast.error("Reorder failed");
    }
  };

  const makePrimary = async (img) => {
    if (sorted[0]?.id === img.id) return;
    try {
      // Push the current primary down and move target to order=1
      await api.patch(`/products/${productId}/images/${img.id}`, { order: 1 });
      let next = 2;
      for (const other of sorted) {
        if (other.id === img.id) continue;
        await api.patch(`/products/${productId}/images/${other.id}`, { order: next++ });
      }
      await refreshFromServer();
      toast.success("Primary photo set");
    } catch (e) {
      toast.error("Failed");
    }
  };

  const remove = async (img) => {
    if (!confirm("Delete this photo?")) return;
    try {
      await api.delete(`/products/${productId}/images/${img.id}`);
      await refreshFromServer();
      toast.success("Deleted");
    } catch (e) {
      toast.error("Failed");
    }
  };

  return (
    <div className="space-y-3" data-testid={`gallery-editor-${productId}`}>
      <div className="text-[10px] uppercase tracking-[0.15em] text-[#57534E] font-bold">
        Photo Gallery ({sorted.length})
      </div>

      {/* Existing photos */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {sorted.map((img, idx) => {
          const isPrimary = idx === 0;
          const captionDraft = editingCaptions[img.id] ?? img.caption ?? "";
          const dirty = editingCaptions[img.id] !== undefined && captionDraft !== (img.caption || "");
          const isDragOver = dragOverId === img.id && dragId && dragId !== img.id;
          return (
            <div
              key={img.id}
              draggable
              onDragStart={(e) => {
                setDragId(img.id);
                e.dataTransfer.effectAllowed = "move";
                try { e.dataTransfer.setData("text/plain", img.id); } catch {}
              }}
              onDragEnter={(e) => { e.preventDefault(); setDragOverId(img.id); }}
              onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = "move"; }}
              onDragLeave={() => setDragOverId((cur) => (cur === img.id ? null : cur))}
              onDrop={(e) => {
                e.preventDefault();
                const sourceId = dragId || e.dataTransfer.getData("text/plain");
                setDragId(null);
                setDragOverId(null);
                if (sourceId && sourceId !== img.id) reorderTo(sourceId, img.id);
              }}
              onDragEnd={() => { setDragId(null); setDragOverId(null); }}
              className={`border rounded-md p-3 bg-white transition-colors ${
                isDragOver ? "border-[#2B4C3B] ring-2 ring-[#2B4C3B]/20" : "border-[#E5E0D8]"
              } ${dragId === img.id ? "opacity-50" : ""}`}
              data-testid={`gallery-photo-${img.id}`}
            >
              <div className="flex gap-3">
                <div className="flex flex-col items-center gap-1 shrink-0">
                  <button
                    type="button"
                    className="text-[#A8A29E] cursor-grab active:cursor-grabbing"
                    aria-label="Drag to reorder"
                    data-testid={`drag-handle-${img.id}`}
                    title="Drag to reorder"
                  >
                    <GripVertical size={14} />
                  </button>
                  <ProductImage
                    productId={productId}
                    hasImage
                    imageId={img.id}
                    version={version}
                    alt={img.caption || "Photo"}
                    className="w-20 h-20 rounded-md border border-[#E5E0D8]"
                  />
                </div>
                <div className="flex-1 min-w-0 space-y-1">
                  <div className="flex items-center gap-1 text-xs">
                    {isPrimary ? (
                      <span className="inline-flex items-center gap-1 text-[#3F6212] font-semibold">
                        <Star size={11} fill="currentColor" /> Primary
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => makePrimary(img)}
                        data-testid={`make-primary-${img.id}`}
                        className="text-[#57534E] hover:text-[#2B4C3B]"
                      >
                        Make primary
                      </button>
                    )}
                    <span className="text-[#57534E] ml-auto">#{img.order}</span>
                  </div>
                  <textarea
                    value={captionDraft}
                    onChange={(e) => setEditingCaptions((s) => ({ ...s, [img.id]: e.target.value }))}
                    placeholder="Caption — e.g. Subway tile, brass fixtures"
                    rows={2}
                    data-testid={`caption-${img.id}`}
                    className="w-full bg-white border border-[#E5E0D8] rounded-md px-2 py-1 text-sm resize-y"
                  />
                  <div className="flex items-center gap-1">
                    {dirty && (
                      <button
                        type="button"
                        onClick={() => saveCaption(img.id)}
                        data-testid={`save-caption-${img.id}`}
                        className="inline-flex items-center gap-1 text-xs bg-[#2B4C3B] text-white px-2 py-1 rounded-md font-semibold"
                      >
                        <Save size={11} /> Save
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => remove(img)}
                      data-testid={`remove-photo-${img.id}`}
                      className="ml-auto p-1 text-[#991B1B] hover:bg-[#FDECEC] rounded"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add new photo */}
      <div className="border border-dashed border-[#E5E0D8] rounded-md p-3 space-y-2 bg-[#F9F8F6]">
        <div className="text-xs font-semibold text-[#1C1917]">Add a photo</div>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          data-testid={`gallery-add-file-${productId}`}
          className="w-full text-sm"
        />
        <input
          value={pendingCaption}
          onChange={(e) => setPendingCaption(e.target.value)}
          placeholder="Caption (optional) — e.g. Subway tile + brass fixtures"
          data-testid={`gallery-add-caption-${productId}`}
          className="w-full bg-white border border-[#E5E0D8] rounded-md px-2 py-1 text-sm"
        />
        <button
          type="button"
          disabled={uploading}
          onClick={upload}
          data-testid={`gallery-upload-${productId}`}
          className="inline-flex items-center gap-1 bg-[#2B4C3B] hover:bg-[#1F382B] text-white px-3 py-1.5 rounded-md text-sm font-semibold disabled:opacity-60"
        >
          <Upload size={12} /> {uploading ? "Uploading…" : "Upload"}
        </button>
      </div>
    </div>
  );
}
