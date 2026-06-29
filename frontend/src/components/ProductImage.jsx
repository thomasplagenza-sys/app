import React from "react";
import { API_BASE } from "../lib/api";
import { ImageIcon } from "lucide-react";

/**
 * Renders a product image using the auth query param so it works in <img src>.
 * Props:
 *  - productId: required
 *  - hasImage: must be true to actually render an image
 *  - imageId: optional — if set, fetches the specific gallery image; otherwise the primary one
 *  - version: optional cache-busting number that forces a reload
 */
export default function ProductImage({ productId, hasImage, imageId, version, alt, className = "", iconSize = 18 }) {
  const token = typeof window !== "undefined" ? localStorage.getItem("access_token") : null;
  if (!hasImage || !productId || !token) {
    return (
      <div
        className={`flex items-center justify-center bg-[#F3F0EA] text-[#A8A29E] ${className}`}
        aria-label="No image"
      >
        <ImageIcon size={iconSize} />
      </div>
    );
  }
  const base = imageId
    ? `${API_BASE}/products/${productId}/images/${imageId}`
    : `${API_BASE}/products/${productId}/image`;
  const v = version != null ? `&v=${version}` : "";
  const src = `${base}?auth=${encodeURIComponent(token)}${v}`;
  return <img src={src} alt={alt || "product"} className={`object-cover ${className}`} />;
}
