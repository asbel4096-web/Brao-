"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus } from "lucide-react";
import {
  PLATE_DECLARE_ERROR,
  PLATE_DOC_ERROR,
  PLATE_NOTICE_TEXT,
  validatePlateDoc,
} from "@/lib/listing-payload";

/**
 * خطوة إقرار ملكية اللوحة (مطابقة للتطبيق plate_ownership_step.dart):
 * نص قانوني + مربع إقرار إلزامي + صورة وثيقة واحدة إلزامية (صورة فقط، < 15 ميغابايت).
 * تُعرض لقسم «لوحات أرقام مميزة» فقط. الحالة تملكها الصفحة.
 */
export function PlateOwnership({
  declared,
  doc,
  showErrors,
  onDeclaredChange,
  onDocChange,
  onError,
}: {
  declared: boolean;
  doc: File | null;
  showErrors: boolean;
  onDeclaredChange: (v: boolean) => void;
  onDocChange: (f: File | null) => void;
  /** خطأ اختيار الصورة (حجم/نوع) — تعرضه الصفحة. */
  onError: (message: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!doc) {
      setPreview(null);
      return;
    }
    const url = URL.createObjectURL(doc);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [doc]);

  const declareErr = showErrors && !declared;
  const docErr = showErrors && !doc;

  return (
    <div
      data-testid="plate-ownership-step"
      className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900"
    >
      <p className="text-sm leading-6 text-slate-700 dark:text-slate-200">
        {PLATE_NOTICE_TEXT}
      </p>

      <label className="mt-2 flex cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          data-testid="plate-declare-checkbox"
          checked={declared}
          onChange={(e) => onDeclaredChange(e.target.checked)}
          className="h-4 w-4 accent-brand-600"
        />
        <span className="text-[13px] font-black text-slate-800 dark:text-slate-100">
          أُقرّ بذلك
        </span>
      </label>
      {declareErr && (
        <p className="mt-1 text-xs font-bold text-rose-600">{PLATE_DECLARE_ERROR}</p>
      )}

      <p className="mt-3 text-[13px] font-black text-slate-800 dark:text-slate-100">
        صورة وثيقة الملكية
      </p>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          const reason = validatePlateDoc(f);
          if (reason) {
            onError(reason);
            return;
          }
          onDocChange(f);
        }}
      />
      {!doc ? (
        <button
          type="button"
          data-testid="plate-doc-pick"
          onClick={() => inputRef.current?.click()}
          className="mt-2 inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-bold text-slate-700 transition hover:border-brand-400 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
        >
          <ImagePlus size={16} />
          إرفاق صورة الوثيقة
        </button>
      ) : (
        <div className="mt-2 flex items-center gap-3">
          {preview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={preview}
              alt="وثيقة الملكية"
              className="h-[72px] w-[72px] rounded-lg object-cover ring-1 ring-slate-200"
            />
          )}
          <button
            type="button"
            data-testid="plate-doc-remove"
            onClick={() => onDocChange(null)}
            className="text-sm font-bold text-brand-700 hover:underline dark:text-brand-300"
          >
            إزالة
          </button>
        </div>
      )}
      {docErr && (
        <p className="mt-1.5 text-xs font-bold text-rose-600">{PLATE_DOC_ERROR}</p>
      )}
    </div>
  );
}
