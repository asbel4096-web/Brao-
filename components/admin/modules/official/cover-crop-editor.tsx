"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  COVER_ASPECT,
  COVER_MAX_SCALE,
  COVER_OUTPUT,
  appPageAspect,
  centered,
  clampOffset,
  safeZone,
  sourceRect,
  visibleIn,
  zoomAround,
  type Point,
  type Size,
} from "@/lib/official/cover-crop";

/**
 * 2026-11-21: محرّر غلاف الحساب الرسمي في لوحة الموقع — مطابق لمحرّر التطبيق:
 * إطار 2:1، سحب للتحريك، وتكبير بإصبعين أو بعجلة الفأرة أو بالمنزلق، وإطار منقّط لما يظهر على كل
 * الشاشات، ومعاينتان (التطبيق/الموقع). «نشر الغلاف» يقصّ محلياً إلى 1600×800 JPEG.
 */
export function CoverCropEditor({
  file,
  busy,
  onCancel,
  onPublish,
}: {
  file: File;
  busy: boolean;
  onCancel: () => void;
  onPublish: (blob: Blob) => void;
}) {
  const [src, setSrc] = useState<string | null>(null);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [frameW, setFrameW] = useState(0);
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const boxRef = useRef<HTMLDivElement>(null);
  const state = useRef({ scale: 1, offset: { x: 0, y: 0 } as Point });
  const pointers = useRef(new Map<number, Point>());
  const gesture = useRef<{ scale: number; offset: Point; focal: Point; dist: number } | null>(null);
  const inited = useRef(false);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    setSrc(url);
    const im = new window.Image();
    im.onload = () => setImg(im);
    im.onerror = () => setError("تعذّرت قراءة الصورة. اختر صورة أخرى.");
    im.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setFrameW(e.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, [img]);

  const imgSize: Size | null = img ? { width: img.naturalWidth, height: img.naturalHeight } : null;
  const frame: Size = { width: frameW, height: frameW / COVER_ASPECT };

  const apply = useCallback((s: number, o: Point) => {
    state.current = { scale: s, offset: o };
    setScale(s);
    setOffset(o);
  }, []);

  useEffect(() => {
    if (!imgSize || !frame.width) return;
    if (!inited.current) {
      inited.current = true;
      apply(1, centered(imgSize, frame, 1));
    } else {
      apply(state.current.scale, clampOffset(state.current.offset, imgSize, frame, state.current.scale));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [frame.width, img]);

  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = boxRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const centroid = (): Point => {
    const pts = [...pointers.current.values()];
    return {
      x: pts.reduce((a, p) => a + p.x, 0) / pts.length,
      y: pts.reduce((a, p) => a + p.y, 0) / pts.length,
    };
  };
  const spread = (): number => {
    const pts = [...pointers.current.values()];
    return pts.length < 2 ? 0 : Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
  };
  const startGesture = () => {
    gesture.current = pointers.current.size
      ? { ...state.current, focal: centroid(), dist: spread() }
      : null;
  };
  const updateGesture = () => {
    const g = gesture.current;
    if (!g || !imgSize) return;
    const c = centroid();
    let next = g.scale;
    if (pointers.current.size >= 2 && g.dist > 0) {
      next = Math.min(Math.max(g.scale * (spread() / g.dist), 1), COVER_MAX_SCALE);
    }
    const z = zoomAround(g.offset, g.focal, g.scale, next);
    apply(next, clampOffset({ x: z.x + c.x - g.focal.x, y: z.y + c.y - g.focal.y }, imgSize, frame, next));
  };
  const zoomTo = (next: number, focal: Point) => {
    if (!imgSize) return;
    const s = Math.min(Math.max(next, 1), COVER_MAX_SCALE);
    const z = zoomAround(state.current.offset, focal, state.current.scale, s);
    apply(s, clampOffset(z, imgSize, frame, s));
  };

  // عجلة الفأرة تكبّر الصورة دون تمرير الصفحة: مستمع أصلي غير «passive» (onWheel في React لا يمنع التمرير).
  const zoomRef = useRef(zoomTo);
  zoomRef.current = zoomTo;
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomRef.current(state.current.scale * (e.deltaY < 0 ? 1.08 : 1 / 1.08), {
        x: e.clientX - r.left,
        y: e.clientY - r.top,
      });
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [img]);

  // «إعادة الضبط» كما في التطبيق: بلا تكبير، والصورة في المنتصف.
  const reset = () => {
    if (!imgSize || !frame.width) return;
    apply(1, centered(imgSize, frame, 1));
  };

  const crop = imgSize && frame.width ? sourceRect(imgSize, frame, scale, offset) : null;
  const safe = safeZone();

  const publish = () => {
    if (!img || !crop) return;
    const canvas = document.createElement("canvas");
    canvas.width = COVER_OUTPUT.width;
    canvas.height = COVER_OUTPUT.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, crop.x, crop.y, crop.width, crop.height, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((b) => b && onPublish(b), "image/jpeg", 0.85);
  };

  if (error) return <p className="text-sm font-bold text-rose-600">{error}</p>;
  if (!img || !src) return <div className="skeleton aspect-[2/1] w-full rounded-2xl" />;

  const s = imgSize && frame.width ? Math.max(frame.width / imgSize.width, frame.height / imgSize.height) * scale : 0;

  return (
    <div className="space-y-4" dir="rtl">
      <p className="text-center text-xs font-bold text-slate-500 dark:text-slate-400">
        اسحب لتحريك الصورة، وقرّب بإصبعين أو بعجلة الفأرة للتكبير.
      </p>
      <div
        ref={boxRef}
        className="relative aspect-[2/1] w-full touch-none select-none overflow-hidden rounded-2xl bg-slate-900"
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          pointers.current.set(e.pointerId, local(e));
          startGesture();
        }}
        onPointerMove={(e) => {
          if (!pointers.current.has(e.pointerId)) return;
          pointers.current.set(e.pointerId, local(e));
          updateGesture();
        }}
        onPointerUp={(e) => {
          pointers.current.delete(e.pointerId);
          startGesture();
        }}
        onPointerCancel={(e) => {
          pointers.current.delete(e.pointerId);
          startGesture();
        }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          draggable={false}
          className="pointer-events-none absolute max-w-none"
          style={{
            left: offset.x,
            top: offset.y,
            width: (imgSize?.width ?? 0) * s,
            height: (imgSize?.height ?? 0) * s,
          }}
        />
        <div
          className="pointer-events-none absolute border-[1.5px] border-dashed border-white/85"
          style={{
            left: `${safe.x * 100}%`,
            top: `${safe.y * 100}%`,
            width: `${safe.width * 100}%`,
            height: `${safe.height * 100}%`,
          }}
        />
      </div>
      <div className="flex items-center gap-3">
        <input
          type="range"
          min={1}
          max={COVER_MAX_SCALE}
          step={0.01}
          value={scale}
          onChange={(e) => zoomTo(Number(e.target.value), { x: frame.width / 2, y: frame.height / 2 })}
          className="min-w-0 flex-1 accent-blue-600"
          aria-label="التكبير"
        />
        <button
          type="button"
          onClick={reset}
          disabled={busy}
          className="shrink-0 text-xs font-black text-slate-600 disabled:opacity-50 dark:text-slate-300"
        >
          إعادة الضبط
        </button>
      </div>
      <p className="text-center text-[11px] text-slate-500 dark:text-slate-400">
        الإطار المنقّط يظهر على كل الشاشات؛ ما خارجه قد يُقصّ على بعضها.
      </p>
      {crop && (
        <div>
          <p className="mb-2 text-sm font-black text-slate-900 dark:text-white">معاينة قبل النشر</p>
          <div className="grid grid-cols-2 gap-3">
            <Preview label="في التطبيق" aspect={appPageAspect()} img={img} crop={crop} />
            <Preview label="في الموقع" aspect={2.4} img={img} crop={crop} />
          </div>
        </div>
      )}
      <div className="flex gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={busy}
          className="h-11 flex-1 rounded-xl border border-slate-300 text-sm font-black text-slate-700 disabled:opacity-50 dark:border-slate-700 dark:text-slate-200"
        >
          إلغاء
        </button>
        <button
          type="button"
          onClick={publish}
          disabled={busy}
          className="h-11 flex-1 rounded-xl bg-blue-700 text-sm font-black text-white disabled:opacity-60"
        >
          {busy ? "جارٍ النشر…" : "نشر الغلاف"}
        </button>
      </div>
    </div>
  );
}

function Preview({
  label,
  aspect,
  img,
  crop,
}: {
  label: string;
  aspect: number;
  img: HTMLImageElement;
  crop: { x: number; y: number; width: number; height: number };
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const v = visibleIn(crop, aspect);
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(img, v.x, v.y, v.width, v.height, 0, 0, c.width, c.height);
  }, [img, crop, aspect]);
  return (
    <div className="space-y-1">
      <canvas
        ref={ref}
        width={480}
        height={Math.round(480 / aspect)}
        className="w-full rounded-xl bg-slate-900"
        style={{ aspectRatio: String(aspect) }}
      />
      <p className="text-center text-[11px] font-bold text-slate-500 dark:text-slate-400">{label}</p>
    </div>
  );
}
