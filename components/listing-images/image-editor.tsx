"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Crop as CropIcon,
  Eye,
  FlipHorizontal2,
  FlipVertical2,
  Loader2,
  Maximize,
  Redo2,
  RotateCcw,
  RotateCw,
  Scissors,
  SlidersHorizontal,
  Undo2,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  EDIT_LIMITS,
  NO_EDIT,
  clampEdit,
  geometryOf,
  turnedSize,
  withContent,
  withFlip,
  withRatio,
  withTurn,
  type PhotoEdit,
} from "@/lib/listing-image/core";
import {
  analyzePhoto,
  contentOf,
  drawPhoto,
  editCanvas,
  loadPhoto,
  releasePhoto,
  type EditChoice,
  type PhotoSource,
} from "@/lib/listing-image/process";
import { MAX_ZOOM, WHOLE, cropPixels, endGesture, isWhole, pushHistory, redo, startHistory, undo, zoomCrop, zoomOf, type Crop } from "@/lib/media/geometry";
import { RATIO_CHOICES, resolveKind, type MediaKind } from "@/lib/media/kinds";
import { reportMedia, tooBig } from "@/lib/media/report";
import { mediaRatios } from "@/lib/media/settings";
import { CropStage } from "./crop-stage";

const PREVIEW_SIDE = 1100;
/** قص أصغر من هذا يظهر ضبابياً في صفحة الإعلان. */
const SHARP_SIDE = 600;

type SliderKey = "brightness" | "contrast" | "saturation" | "sharpness" | "denoise" | "shadows";

const SLIDERS: { key: SliderKey; label: string }[] = [
  { key: "brightness", label: "السطوع" },
  { key: "contrast", label: "التباين" },
  { key: "saturation", label: "التشبّع" },
  { key: "shadows", label: "الإضاءة الضعيفة" },
  { key: "sharpness", label: "الوضوح" },
  { key: "denoise", label: "تقليل التشويش" },
];

interface Props {
  file: File;
  /** التعديل المحفوظ لهذه الصورة، أو "auto"، أو NO_EDIT. */
  initial: EditChoice;
  /** نوع الصورة: يحدد النسبة المقترحة أو الثابتة. */
  kind?: MediaKind;
  onSave: (edit: PhotoEdit) => void | Promise<void>;
  onClose: () => void;
}

export function ImageEditor({ file, initial, kind = "listing", onSave, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [spec, setSpec] = useState(() => resolveKind(kind));
  const [history, setHistory] = useState(() => startHistory<PhotoEdit>(NO_EDIT));
  const [tab, setTab] = useState<"crop" | "light">("crop");
  const [before, setBefore] = useState(false);
  const [preview, setPreview] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const edit = history.now;
  const size = useMemo(() => (source ? turnedSize(edit, source.width, source.height) : null), [source, edit.rotate]); // eslint-disable-line react-hooks/exhaustive-deps

  /** بداية كل تعديل: القص الثابت مطبَّق من أول لحظة. */
  const start = useCallback(
    (e: PhotoEdit, s: PhotoSource, ratio = spec.ratio) =>
      spec.locked && !e.crop ? withRatio(e, ratio, s.width, s.height) : e,
    [spec.locked, spec.ratio]
  );

  useEffect(() => {
    let alive = true;
    let loaded: PhotoSource | null = null;
    const open = async () => {
      const refused = await tooBig(file, kind);
      if (refused) throw new Error(refused);
      return Promise.all([
        loadPhoto(file).catch((e) => {
          reportMedia(kind, "image", "rejected", "unreadable", file);
          throw e;
        }),
        mediaRatios(),
      ]);
    };
    open()
      .then(([s, settings]) => {
        if (!alive) return releasePhoto(s);
        loaded = s;
        const resolved = resolveKind(kind, settings);
        setSpec(resolved);
        setSource(s);
        setHistory(startHistory(start(initial === "auto" ? analyzePhoto(s) : initial, s, resolved.ratio)));
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
      if (loaded) releasePhoto(loaded);
    };
    // initial يُقرأ مرة واحدة عند فتح المحرر.
  }, [file, kind]); // eslint-disable-line react-hooks/exhaustive-deps

  // القص والتحريك لا يعيدان معالجة الصورة: يتغير موضعها تحت الإطار فقط.
  const look = JSON.stringify({ ...edit, crop: null, ratio: null });
  useEffect(() => {
    const target = canvasRef.current;
    if (!target || !source) return;
    const frame = requestAnimationFrame(() => {
      const shown = JSON.parse(look) as PhotoEdit;
      const canvas = drawPhoto(source, shown, PREVIEW_SIDE);
      // «قبل» يبقى بنفس التدوير والقص حتى تكون المقارنة على نفس المنظر.
      if (!before) editCanvas(canvas, shown);
      target.width = canvas.width;
      target.height = canvas.height;
      target.getContext("2d")?.drawImage(canvas, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [source, look, before]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return onClose();
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.key.toLowerCase();
      if (k !== "z" && k !== "y") return;
      e.preventDefault();
      setHistory(k === "y" || e.shiftKey ? redo : undo);
    };
    document.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onClose]);

  const change = (next: (e: PhotoEdit) => PhotoEdit, gesture?: string) => {
    setNote("");
    setHistory((h) => pushHistory(h, clampEdit(next(h.now)), gesture));
  };
  const end = () => setHistory(endGesture);
  const onCrop = (next: (c: Crop) => Crop, gesture: string) => change((e) => ({ ...e, crop: next(e.crop ?? WHOLE) }), gesture);

  const sw = source?.width ?? 1;
  const sh = source?.height ?? 1;
  const zoom = size ? zoomOf(edit.crop ?? WHOLE, size.w, size.h) : 1;
  const zoomTo = (z: number, gesture?: string) =>
    size && change((e) => ({ ...e, crop: zoomCrop(e.crop ?? WHOLE, z, 0.5, 0.5, size.w, size.h) }), gesture);
  const cut = size ? cropPixels(edit.crop, size.w, size.h) : null;
  const small = !!cut && Math.max(cut.w, cut.h) < SHARP_SIDE;
  const blank = source ? start(NO_EDIT, source) : NO_EDIT;
  const changed = JSON.stringify(edit) !== JSON.stringify(blank);

  const trim = () => {
    const content = source && contentOf(source, edit);
    if (!content) return setNote("لا توجد فراغات حول الصورة.");
    change((e) => withContent(e, content, sw, sh));
  };

  const save = async () => {
    setSaving(true);
    setError("");
    try {
      await onSave(edit);
    } catch (e) {
      console.error("photo edit failed", e);
      reportMedia(kind, "image", "process", "compress", file);
      setError("تعذّر حفظ التعديل. حاول مرة أخرى.");
      setSaving(false);
    }
  };

  const tool =
    "inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-bold text-slate-700 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";
  const glass = "grid h-11 w-11 place-items-center rounded-full text-white disabled:opacity-35";
  const chip = (on: boolean) =>
    `min-h-[40px] rounded-full border px-3.5 text-[13px] font-black ${on ? "border-orange-500 bg-orange-500 text-slate-950" : "border-slate-200 bg-white text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"}`;
  const ratios = [spec.ratio, ...RATIO_CHOICES.filter((r) => r !== spec.ratio)];

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تعديل الصورة"
      className="fixed inset-0 z-[300] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
    >
      <div className="flex h-[100dvh] w-full max-w-5xl flex-col overflow-hidden bg-white dark:bg-slate-900 sm:h-auto sm:max-h-[96dvh] sm:rounded-3xl">
        <div className="flex items-center justify-between gap-2 bg-gradient-to-l from-brand-800 to-brand-600 px-3 py-2 text-white">
          <button type="button" onClick={onClose} aria-label="إغلاق" className={glass}>
            <X size={20} />
          </button>
          <h2 className="truncate text-base font-black">تعديل الصورة</h2>
          <div className="flex">
            <button type="button" aria-label="تراجع" disabled={!history.past.length} onClick={() => setHistory(undo)} className={glass}>
              <Undo2 size={19} />
            </button>
            <button type="button" aria-label="إعادة" disabled={!history.future.length} onClick={() => setHistory(redo)} className={glass}>
              <Redo2 size={19} />
            </button>
          </div>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <div className="flex shrink-0 flex-col items-center bg-slate-950 md:min-w-0 md:flex-1">
            {error && !source ? (
              <p role="alert" className="p-10 text-center text-sm font-bold text-rose-300">{error}</p>
            ) : (
              <CropStage
                canvas={canvasRef}
                size={size}
                crop={edit.crop}
                preview={preview}
                round={kind === "avatar"}
                grid={tab === "crop"}
                onCrop={onCrop}
                onEnd={end}
              />
            )}
            <div className="flex w-full flex-wrap items-center justify-center gap-2 px-3 pb-3 pt-2">
              <div className="flex gap-1 rounded-full bg-white/10 p-1" role="group" aria-label="مقارنة">
                {[true, false].map((v) => (
                  <button
                    key={String(v)}
                    type="button"
                    aria-pressed={before === v}
                    onClick={() => setBefore(v)}
                    className={`min-h-[36px] rounded-full px-4 text-xs font-black ${before === v ? "bg-white text-slate-900" : "text-white"}`}
                  >
                    {v ? "قبل" : "بعد"}
                  </button>
                ))}
              </div>
              <button
                type="button"
                aria-pressed={preview}
                onClick={() => setPreview((v) => !v)}
                className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-4 text-xs font-black ${preview ? "bg-white text-slate-900" : "bg-white/10 text-white"}`}
              >
                <Eye size={15} /> معاينة النتيجة
              </button>
              {cut && (
                <span dir="ltr" data-testid="crop-size" className="text-[11px] font-bold tabular-nums text-slate-300">
                  {cut.w} × {cut.h}
                </span>
              )}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 md:w-[340px] md:flex-none">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-800" role="tablist">
              {([["crop", "القص", CropIcon], ["light", "الإضاءة", SlidersHorizontal]] as const).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={tab === id}
                  onClick={() => setTab(id)}
                  className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg text-sm font-black ${tab === id ? "bg-white text-brand-700 shadow-sm dark:bg-slate-700 dark:text-white" : "text-slate-500 dark:text-slate-300"}`}
                >
                  <Icon size={16} /> {label}
                </button>
              ))}
            </div>

            {tab === "crop" ? (
              <>
                {spec.locked ? (
                  <p className="text-[12px] font-bold leading-6 text-slate-600 dark:text-slate-300">
                    {spec.label} بنسبة <span dir="ltr">{spec.ratio}</span>. حرّك الصورة وكبّرها حتى يظهر المهم داخل الإطار.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-2" role="group" aria-label="نسبة القص">
                    <button
                      type="button"
                      aria-pressed={!edit.ratio && isWhole(edit.crop)}
                      disabled={!source}
                      onClick={() => change((e) => withRatio(e, null, sw, sh))}
                      className={`${chip(!edit.ratio && isWhole(edit.crop))} inline-flex items-center gap-1.5`}
                    >
                      <Maximize size={14} /> كاملة
                    </button>
                    {ratios.map((r, i) => (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={edit.ratio === r}
                        disabled={!source}
                        onClick={() => change((e) => withRatio(e, r, sw, sh))}
                        className={chip(edit.ratio === r)}
                      >
                        <span dir="ltr">{r}</span>
                        {i === 0 && " مقترحة"}
                      </button>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <button type="button" aria-label="تصغير" disabled={zoom <= 1.001} onClick={() => zoomTo(zoom / 1.2)} className={tool}>
                    <ZoomOut size={16} />
                  </button>
                  <input
                    type="range"
                    aria-label="التكبير"
                    min={1}
                    max={MAX_ZOOM}
                    step={0.01}
                    value={zoom}
                    disabled={!source}
                    onChange={(e) => zoomTo(Number(e.target.value), "zoom")}
                    onPointerUp={end}
                    className="min-w-0 flex-1 accent-orange-500"
                  />
                  <button type="button" aria-label="تكبير" disabled={!source || zoom >= MAX_ZOOM - 0.001} onClick={() => zoomTo(zoom * 1.2)} className={tool}>
                    <ZoomIn size={16} />
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button type="button" disabled={!source} className={tool} onClick={() => change((e) => withTurn(e, 1, sw, sh))}>
                    <RotateCw size={15} /> تدوير يمين
                  </button>
                  <button type="button" disabled={!source} className={tool} onClick={() => change((e) => withTurn(e, -1, sw, sh))}>
                    <RotateCcw size={15} /> تدوير يسار
                  </button>
                  <button type="button" disabled={!source} className={tool} onClick={() => change((e) => withFlip(e, true, false))}>
                    <FlipHorizontal2 size={15} /> قلب أفقي
                  </button>
                  <button type="button" disabled={!source} className={tool} onClick={() => change((e) => withFlip(e, false, true))}>
                    <FlipVertical2 size={15} /> قلب عمودي
                  </button>
                </div>
                <button type="button" disabled={!source} className={`${tool} w-full`} onClick={trim}>
                  <Scissors size={15} /> إزالة الفراغات
                </button>
                {small && (
                  <p className="text-[12px] font-bold leading-5 text-amber-700 dark:text-amber-300">
                    الجزء المختار صغير، وقد يظهر غير واضح. قلّل التكبير أو اختر صورة أكبر.
                  </p>
                )}
              </>
            ) : (
              <>
                <button
                  type="button"
                  disabled={!source}
                  onClick={() => source && change((e) => ({ ...analyzePhoto(source), ...geometryOf(e) }))}
                  className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 text-sm font-black text-white disabled:opacity-50"
                >
                  <Wand2 size={16} /> تحسين تلقائي
                </button>
                {SLIDERS.map(({ key, label }) => (
                  <label key={key} className="block">
                    <span className="flex justify-between text-[12px] font-bold text-slate-600 dark:text-slate-300">
                      <span>{label}</span>
                      <span dir="ltr">{edit[key]}</span>
                    </span>
                    <input
                      type="range"
                      aria-label={label}
                      min={EDIT_LIMITS[key][0]}
                      max={EDIT_LIMITS[key][1]}
                      value={edit[key]}
                      disabled={!source}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        setBefore(false);
                        change((p) => ({ ...p, [key]: v }), key);
                      }}
                      onPointerUp={end}
                      className="w-full accent-brand-600"
                    />
                  </label>
                ))}
                <p className="text-[11px] leading-5 text-slate-500">
                  التحسين يعدّل الإضاءة والوضوح فقط. لا يغيّر لون السيارة ولا يخفي الخدوش أو العيوب.
                </p>
              </>
            )}
            {note && <p role="status" className="text-[12px] font-bold text-slate-600 dark:text-slate-300">{note}</p>}
          </div>
        </div>

        {error && source && <p role="alert" className="px-4 pb-2 text-center text-sm font-bold text-rose-700 dark:text-rose-300">{error}</p>}
        <div
          className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <button type="button" className={`${tool} flex-1`} onClick={onClose}>
            إلغاء
          </button>
          <button
            type="button"
            disabled={!source || !changed}
            onClick={() => change(() => blank)}
            className={`${tool} flex-1`}
          >
            الأصل
          </button>
          <button
            type="button"
            disabled={!source || saving}
            onClick={save}
            className="flex min-h-[44px] flex-[2] items-center justify-center gap-2 rounded-xl bg-gradient-to-l from-brand-800 to-brand-600 px-4 text-sm font-black text-white disabled:opacity-50"
          >
            {saving && <Loader2 size={16} className="animate-spin" />} حفظ
          </button>
        </div>
      </div>
    </div>
  );
}
