"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCcw, RotateCw, Undo2, Wand2, X } from "lucide-react";
import { EDIT_LIMITS, NO_EDIT, clampEdit, type PhotoEdit } from "@/lib/listing-image/core";
import {
  analyzePhoto,
  drawPhoto,
  editCanvas,
  loadPhoto,
  releasePhoto,
  type EditChoice,
  type PhotoSource,
} from "@/lib/listing-image/process";

const PREVIEW_SIDE = 900;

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
  onSave: (edit: PhotoEdit) => void;
  onClose: () => void;
}

export function ImageEditor({ file, initial, onSave, onClose }: Props) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [source, setSource] = useState<PhotoSource | null>(null);
  const [edit, setEdit] = useState<PhotoEdit>(NO_EDIT);
  const [before, setBefore] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    let loaded: PhotoSource | null = null;
    loadPhoto(file)
      .then((s) => {
        if (!alive) return releasePhoto(s);
        loaded = s;
        setSource(s);
        setEdit(initial === "auto" ? analyzePhoto(s) : initial);
      })
      .catch((e: Error) => alive && setError(e.message));
    return () => {
      alive = false;
      if (loaded) releasePhoto(loaded);
    };
    // initial يُقرأ مرة واحدة عند فتح المحرر.
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const target = canvasRef.current;
    if (!target || !source) return;
    const frame = requestAnimationFrame(() => {
      const shown = before ? NO_EDIT : edit;
      // «قبل» يبقى بنفس التدوير حتى تكون المقارنة على نفس المنظر.
      const canvas = drawPhoto(source, edit.rotate, PREVIEW_SIDE);
      editCanvas(canvas, shown);
      target.width = canvas.width;
      target.height = canvas.height;
      target.getContext("2d")?.drawImage(canvas, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [source, edit, before]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose]);

  const change = (patch: Partial<PhotoEdit>) => setEdit((p) => clampEdit({ ...p, ...patch }));
  const turn = (deg: number) => change({ rotate: (edit.rotate + deg) as PhotoEdit["rotate"] });

  const tool =
    "inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-[13px] font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200";

  return (
    <div
      dir="rtl"
      role="dialog"
      aria-modal="true"
      aria-label="تحسين الصورة"
      className="fixed inset-0 z-[120] flex items-end justify-center bg-black/70 sm:items-center sm:p-4"
    >
      <div className="flex max-h-[100dvh] w-full max-w-4xl flex-col overflow-hidden rounded-t-3xl bg-white dark:bg-slate-900 sm:rounded-3xl">
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800">
          <h2 className="text-base font-black text-slate-900 dark:text-white">تحسين الصورة</h2>
          <button type="button" onClick={onClose} aria-label="إغلاق" className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 dark:bg-slate-800">
            <X size={18} />
          </button>
        </div>

        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:flex-row">
          <div className="sticky top-0 z-10 flex shrink-0 flex-col items-center justify-center gap-2 bg-slate-950 p-3 md:static md:flex-1">
            {error ? (
              <p className="p-8 text-center text-sm font-bold text-rose-300">{error}</p>
            ) : (
              <canvas ref={canvasRef} data-testid="editor-preview" className="max-h-[38dvh] max-w-full rounded-lg md:max-h-[60dvh]" />
            )}
            <div className="flex gap-1 rounded-full bg-white/10 p-1" role="group" aria-label="مقارنة">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  aria-pressed={before === v}
                  onClick={() => setBefore(v)}
                  className={`rounded-full px-5 py-1 text-xs font-black ${before === v ? "bg-white text-slate-900" : "text-white"}`}
                >
                  {v ? "قبل" : "بعد"}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3 p-4 md:w-80 md:overflow-y-auto">
            <button
              type="button"
              disabled={!source}
              onClick={() => source && setEdit({ ...analyzePhoto(source), rotate: edit.rotate })}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-4 py-3 text-sm font-black text-white disabled:opacity-50"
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
                  onChange={(e) => change({ [key]: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            ))}

            <div className="grid grid-cols-3 gap-2">
              <button type="button" className={tool} onClick={() => turn(270)}>
                <RotateCcw size={15} /> يسار
              </button>
              <button type="button" className={tool} onClick={() => turn(90)}>
                <RotateCw size={15} /> يمين
              </button>
              <button type="button" className={tool} onClick={() => setEdit({ ...NO_EDIT })}>
                <Undo2 size={15} /> الأصل
              </button>
            </div>

            <p className="text-[11px] leading-5 text-slate-500">
              التحسين يعدّل الإضاءة والوضوح فقط. لا يغيّر لون السيارة ولا يخفي الخدوش أو العيوب.
            </p>
          </div>
        </div>

        <div
          className="flex gap-2 border-t border-slate-200 p-3 dark:border-slate-800"
          style={{ paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
        >
          <button type="button" className={`${tool} flex-1`} onClick={onClose}>
            إلغاء
          </button>
          <button
            type="button"
            disabled={!source}
            onClick={() => onSave(edit)}
            className="flex-[2] rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-black text-white disabled:opacity-50"
          >
            حفظ
          </button>
        </div>
      </div>
    </div>
  );
}
