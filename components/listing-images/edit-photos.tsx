"use client";

/** إدارة صور إعلان منشور: ترتيب، صورة رئيسية، حذف، إضافة، تحسين. */
import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, GripVertical, ImagePlus, Loader2, Star, Wand2, X } from "lucide-react";
import { NO_EDIT, hasSiteStamp, isNoEdit, type PhotoEdit } from "@/lib/listing-image/core";
import { moved, usePhotoOrder } from "@/components/media/photo-order";
import { fetchStored } from "@/lib/media/form-photo";
import { kindOfCategory } from "@/lib/media/kinds";
import { reportMedia, tooBig } from "@/lib/media/report";
import { REPEATED, withoutRepeats } from "@/lib/media/same-photo";
import { loadPhoto, releasePhoto } from "@/lib/listing-image/process";
import { uploadListingPhoto } from "@/lib/listing-image/upload";
import { ImageEditor } from "./image-editor";
import { PhotoThumb } from "./photo-thumb";
import { SmartImage } from "./smart-image";

export const MAX_PHOTOS = 20;
const MAX_MB = 25;

export interface EditPhoto {
  id: string;
  /** الصورة المخزّنة أصلاً (تبقى كما هي ما لم تُعدَّل). */
  url?: string;
  /** ملف جديد، أو نسخة محمّلة من الصورة المخزّنة لتعديلها. */
  file?: File;
  edit?: PhotoEdit;
}

export function photosFromUrls(urls: unknown): EditPhoto[] {
  return (Array.isArray(urls) ? urls : [])
    .filter((u): u is string => typeof u === "string" && !!u)
    .map((url, i) => ({ id: `${i}-${url}`, url }));
}

const needsUpload = (p: EditPhoto) => !p.url || (!!p.edit && !isNoEdit(p.edit));

/**
 * يرفع الجديد والمعدَّل فقط ويعيد الروابط بالترتيب. ما يُرفع يُحفظ في الحالة
 * فوراً، فإعادة المحاولة بعد فشل لا ترفعه مرة ثانية.
 */
export async function commitPhotos(
  uid: string,
  photos: EditPhoto[],
  onChange: (next: EditPhoto[]) => void,
  onProgress?: (done: number, total: number) => void,
  category = ""
): Promise<string[]> {
  const next = [...photos];
  const total = next.filter(needsUpload).length;
  let done = 0;
  for (let i = 0; i < next.length; i++) {
    const p = next[i];
    if (!needsUpload(p)) continue;
    onProgress?.(done++, total);
    const url = await uploadListingPhoto(
      uid,
      p.file!,
      i + 1,
      p.edit ?? "auto",
      !(p.url && hasSiteStamp(p.url)),
      kindOfCategory(category)
    );
    next[i] = { id: p.id, url };
    onChange([...next]);
  }
  return next.map((p) => p.url!);
}

export function EditPhotos({
  photos,
  onChange,
  minPhotos,
  disabled,
  category = "",
}: {
  photos: EditPhoto[];
  onChange: (next: EditPhoto[]) => void;
  minPhotos: number;
  disabled?: boolean;
  category?: string;
}) {
  const input = useRef<HTMLInputElement | null>(null);
  const [editing, setEditing] = useState<EditPhoto | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const move = (from: number, to: number) => {
    const next = moved(photos, from, to);
    if (next !== photos) onChange(next);
  };
  const order = usePhotoOrder(move);

  const add = async (picked: File[]) => {
    setError("");
    const { files, repeated } = await withoutRepeats(photos.flatMap((p) => (p.file ? [p.file] : [])), picked);
    if (repeated) setError(REPEATED);
    if (photos.length + files.length > MAX_PHOTOS) return setError(`الحد الأقصى ${MAX_PHOTOS} صورة.`);
    for (const f of files) {
      if (!f.type.startsWith("image/")) {
        reportMedia(kindOfCategory(category), "image", "rejected", "type", f);
        return setError("اختر صوراً فقط.");
      }
      const refused = await tooBig(f, kindOfCategory(category), MAX_MB);
      if (refused) return setError(refused);
      try {
        releasePhoto(await loadPhoto(f));
      } catch {
        reportMedia(kindOfCategory(category), "image", "rejected", "unreadable", f);
        return setError(`تعذّرت قراءة الصورة «${f.name}». استخدم JPG أو PNG أو WebP.`);
      }
    }
    onChange([...photos, ...files.map((file) => ({ id: `${Date.now()}-${Math.random()}`, file }))]);
  };

  const open = async (p: EditPhoto) => {
    setError("");
    if (p.file) return setEditing(p);
    setBusy(p.id);
    try {
      setEditing({ ...p, file: await fetchStored(p.url!) });
    } catch {
      setError("تعذّر تحميل الصورة لتعديلها. حاول مرة أخرى.");
    } finally {
      setBusy("");
    }
  };

  const round = "grid h-7 w-7 place-items-center rounded-full bg-black/60 text-white disabled:opacity-30";

  return (
    <div>
      <span className="label">صور الإعلان ({photos.length})</span>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {photos.map((p, i) => (
          <div key={p.id} data-testid="edit-photo" data-photo-index={i} className={`${order.over === i ? "ring-4 ring-brand-400 " : ""}relative aspect-[4/3] overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800`}>
            {p.file ? (
              <PhotoThumb file={p.file} edit={p.edit} alt={`صورة ${i + 1}`} boxRatio={4 / 3} sizes="240px" />
            ) : (
              <SmartImage src={p.url!} alt={`صورة ${i + 1}`} sizes="240px" />
            )}
            {i === 0 && (
              <span className="absolute right-1 top-1 rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-black text-white">
                الرئيسية
              </span>
            )}
            <button
              type="button"
              aria-label="حذف الصورة"
              disabled={disabled || photos.length <= minPhotos}
              onClick={() => onChange(photos.filter((x) => x.id !== p.id))}
              className={`${round} absolute left-1 top-1`}
            >
              <X size={14} />
            </button>
            <div className="absolute inset-x-1 bottom-1 flex justify-between">
              {/* RTL: السهم الأيمن يقدّم الصورة نحو الأولى */}
              <button type="button" aria-label="تقديم الصورة" disabled={disabled || i === 0} onClick={() => move(i, i - 1)} className={round}>
                <ChevronRight size={14} />
              </button>
              <button type="button" aria-label="اجعلها الرئيسية" disabled={disabled || i === 0} onClick={() => move(i, 0)} className={round}>
                <Star size={13} />
              </button>
              <button type="button" aria-label="اسحب لترتيب الصورة" disabled={disabled} className={`${round} touch-none cursor-grab active:cursor-grabbing`} {...order.handle(i)}>
                <GripVertical size={13} />
              </button>
              <button type="button" aria-label="تعديل الصورة" disabled={disabled || !!busy} onClick={() => open(p)} className={round}>
                {busy === p.id ? <Loader2 size={13} className="animate-spin" /> : <Wand2 size={13} />}
              </button>
              <button type="button" aria-label="تأخير الصورة" disabled={disabled || i === photos.length - 1} onClick={() => move(i, i + 1)} className={round}>
                <ChevronLeft size={14} />
              </button>
            </div>
          </div>
        ))}
        {photos.length < MAX_PHOTOS && (
          <button
            type="button"
            disabled={disabled}
            onClick={() => input.current?.click()}
            className="flex aspect-[4/3] flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-200 text-slate-500 dark:border-slate-700"
          >
            <ImagePlus size={20} />
            <span className="text-[11px] font-bold">إضافة صور</span>
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        data-testid="edit-photos-input"
        onChange={(e) => {
          add(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
      {error && <p className="mt-2 text-sm font-bold text-rose-700">{error}</p>}
      <p className="mt-2 text-[11px] text-slate-500">
        الصور الجديدة تُحسَّن تلقائياً. الصور المنشورة لا تتغير إلا إذا عدّلتها بنفسك.
      </p>

      {editing?.file && (
        <ImageEditor
          file={editing.file}
          kind={kindOfCategory(category)}
          initial={editing.edit ?? (editing.url ? NO_EDIT : "auto")}
          onClose={() => setEditing(null)}
          onSave={(edit) => {
            onChange(
              photos.map((p) => {
                if (p.id !== editing.id) return p;
                // «الأصل» على صورة منشورة = أبقِ الملف المخزّن دون رفع.
                if (p.url && isNoEdit(edit)) return { id: p.id, url: p.url };
                return { ...p, file: editing.file, edit };
              })
            );
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
