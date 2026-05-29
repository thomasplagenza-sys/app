import React from "react";
import { API_BASE } from "../lib/api";
import { ImageIcon } from "lucide-react";

/**
 * Renders a product image using the auth query param so it works in <img src>.
 * - `productId` is required. If product has no image, shows a placeholder.
 */
export default function ProductImage({ productId, hasImage, alt, className = "", iconSize = 18 }) {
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
  const src = `${API_BASE}/products/${productId}/image?auth=${encodeURIComponent(token)}`;
  return <img src={src} alt={alt || "product"} className={`object-cover ${className}`} />;
}
