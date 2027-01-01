"use client";

/** منطقة المعاينة: الصورة تتحرك تحت إطار ثابت (إصبع، فأرة، عجلة، لوحة مفاتيح). */
import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type KeyboardEvent, type RefObject } from "react";
import { WHOLE, cropRatio, panCrop, zoomCrop, zoomOf, type Crop } from "@/lib/media/geometry";

const PAD = 14;

export function CropStage({
  canvas,
  size,
  crop,
  preview,
  round,
  grid,
  onCrop,
  onEnd,
}: {
  canvas: RefObject<HTMLCanvasElement>;
  /** أبعاد الصورة بعد التدوير. */
  size: { w: number; h: number } | null;
  crop: Crop | null;
  /** معاينة النتيجة وحدها: ما خارج الإطار مخفي. */
  preview: boolean;
  round: boolean;
  grid: boolean;
  onCrop: (next: (crop: Crop) => Crop, gesture: string) => void;
  onEnd: () => void;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const pointers = useRef(new Map<number, { x: number; y: number }>());

  useLayoutEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const watch = new ResizeObserver(measure);
    watch.observe(el);
    return () => watch.disconnect();
  }, []);

  const c = crop ?? WHOLE;
  const ratio = size ? cropRatio(c, size.w, size.h) : 1;
  const room = { w: Math.max(1, box.w - PAD * 2), h: Math.max(1, box.h - PAD * 2) };
  const w = Math.min(room.w, room.h * ratio);
  const frame = { w, h: w / ratio, x: (box.w - w) / 2, y: (box.h - w / ratio) / 2 };

  const live = useRef({ frame, size });
  live.current = { frame, size };

  const zoomAt = (factor: number, clientX: number, clientY: number, gesture: string) => {
    const { frame: f, size: s } = live.current;
    const at = stage.current?.getBoundingClientRect();
    if (!s || !at) return;
    const fx = Math.min(1, Math.max(0, (clientX - at.left - f.x) / f.w));
    const fy = Math.min(1, Math.max(0, (clientY - at.top - f.y) / f.h));
    onCrop((now) => zoomCrop(now, zoomOf(now, s.w, s.h) * factor, fx, fy, s.w, s.h), gesture);
  };

  // العجلة تحتاج مستمعاً غير passive حتى لا تتحرك الصفحة خلف المحرر.
  const wheel = useRef(zoomAt);
  wheel.current = zoomAt;
  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const on = (e: WheelEvent) => {
      e.preventDefault();
      wheel.current(Math.exp(-e.deltaY * 0.0015), e.clientX, e.clientY, "wheel");
    };
    el.addEventListener("wheel", on, { passive: false });
    return () => el.removeEventListener("wheel", on);
  }, []);

  const down = (e: PointerEvent) => {
    if (!size || (e.pointerType === "mouse" && e.button !== 0)) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };

  const move = (e: PointerEvent) => {
    const all = pointers.current;
    const last = all.get(e.pointerId);
    if (!last) return;
    const next = { x: e.clientX, y: e.clientY };
    const other = [...all.entries()].find(([id]) => id !== e.pointerId)?.[1];
    all.set(e.pointerId, next);
    const share = other ? 0.5 : 1;
    const dx = ((next.x - last.x) * share) / frame.w;
    const dy = ((next.y - last.y) * share) / frame.h;
    onCrop((now) => panCrop(now, dx, dy), "drag");
    if (other) {
      const was = Math.hypot(last.x - other.x, last.y - other.y);
      const is = Math.hypot(next.x - other.x, next.y - other.y);
      if (was > 0) zoomAt(is / was, (next.x + other.x) / 2, (next.y + other.y) / 2, "drag");
    }
  };

  const up = (e: PointerEvent) => {
    if (pointers.current.delete(e.pointerId) && !pointers.current.size) onEnd();
  };

  const key = (e: KeyboardEvent) => {
    const step = { ArrowLeft: [-0.03, 0], ArrowRight: [0.03, 0], ArrowUp: [0, -0.03], ArrowDown: [0, 0.03] }[e.key];
    if (step) onCrop((now) => panCrop(now, step[0], step[1]), "keys");
    else if ((e.key === "+" || e.key === "=" || e.key === "-") && size)
      onCrop((now) => zoomCrop(now, zoomOf(now, size.w, size.h) * (e.key === "-" ? 1 / 1.1 : 1.1), 0.5, 0.5, size.w, size.h), "keys");
    else return;
    e.preventDefault();
  };

  const iw = frame.w / c.w;
  const ih = frame.h / c.h;

  return (
    <div
      ref={stage}
      dir="ltr"
      tabIndex={0}
      role="group"
      aria-label="اسحب الصورة لتحريكها داخل الإطار"
      data-testid="crop-stage"
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={key}
      className="relative h-[44dvh] w-full cursor-grab touch-none select-none overflow-hidden outline-none focus-visible:ring-2 focus-visible:ring-orange-400 active:cursor-grabbing md:h-[62dvh]"
    >
      <canvas
        ref={canvas}
        data-testid="editor-preview"
        className="absolute max-w-none"
        style={{ left: frame.x - c.x * iw, top: frame.y - c.y * ih, width: iw, height: ih, visibility: size ? "visible" : "hidden" }}
      />
      {size && (
        <div
          data-testid="crop-frame"
          className={`pointer-events-none absolute border-2 ${preview ? "border-transparent" : "border-orange-400"} ${round ? "rounded-full" : ""}`}
          style={{
            left: frame.x,
            top: frame.y,
            width: frame.w,
            height: frame.h,
            boxShadow: `0 0 0 9999px ${preview ? "#020617" : "rgba(2,6,23,.62)"}`,
          }}
        >
          {grid && !preview && !round && (
            <div className="absolute inset-0 opacity-40">
              {[1, 2].map((n) => (
                <span key={n}>
                  <i className="absolute inset-y-0 w-px bg-white" style={{ left: `${(n * 100) / 3}%` }} />
                  <i className="absolute inset-x-0 h-px bg-white" style={{ top: `${(n * 100) / 3}%` }} />
                </span>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
