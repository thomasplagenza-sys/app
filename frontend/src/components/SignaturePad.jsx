import React, { useEffect, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";

/**
 * Lightweight HTML canvas signature pad — no external deps.
 * Props:
 *  - onChange(dataUrl|null) – fires whenever the user finishes a stroke or clears.
 *  - height – canvas height in px (default 180)
 *  - testId – data-testid attribute
 */
export default function SignaturePad({ onChange, height = 180, testId = "signature-pad" }) {
  const canvasRef = useRef(null);
  const drawingRef = useRef(false);
  const lastRef = useRef(null);
  const [empty, setEmpty] = useState(true);

  // Resize the canvas to match container while accounting for devicePixelRatio.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      const ctx = canvas.getContext("2d");
      ctx.scale(dpr, dpr);
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = "#1C1917";
    };
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);

  const getPoint = (e) => {
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const start = (e) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    canvas.setPointerCapture(e.pointerId);
    drawingRef.current = true;
    lastRef.current = getPoint(e);
  };
  const move = (e) => {
    if (!drawingRef.current) return;
    const p = getPoint(e);
    const ctx = canvasRef.current.getContext("2d");
    ctx.beginPath();
    ctx.moveTo(lastRef.current.x, lastRef.current.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    lastRef.current = p;
  };
  const end = () => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    setEmpty(false);
    if (onChange) onChange(canvasRef.current.toDataURL("image/png"));
  };

  const clear = () => {
    const canvas = canvasRef.current;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setEmpty(true);
    if (onChange) onChange(null);
  };

  return (
    <div className="space-y-2" data-testid={testId}>
      <div
        className="relative rounded-md border border-[#E5E0D8] bg-white overflow-hidden"
        style={{ height }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={start}
          onPointerMove={move}
          onPointerUp={end}
          onPointerCancel={end}
          onPointerLeave={end}
          className="w-full h-full touch-none cursor-crosshair"
          data-testid={`${testId}-canvas`}
        />
        {empty && (
          <div className="absolute inset-0 flex items-center justify-center text-[#A8A29E] text-sm pointer-events-none italic">
            Sign here
          </div>
        )}
        <div className="absolute bottom-0 left-6 right-6 h-px bg-[#1C1917]/30" />
      </div>
      <div className="flex items-center justify-between text-xs text-[#57534E]">
        <span>Sign with mouse, finger, or stylus.</span>
        <button
          type="button"
          onClick={clear}
          data-testid={`${testId}-clear-btn`}
          className="inline-flex items-center gap-1 text-[#2B4C3B] hover:underline"
        >
          <RotateCcw size={12} /> Clear
        </button>
      </div>
    </div>
  );
}
