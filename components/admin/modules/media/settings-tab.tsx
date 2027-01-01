"use client";

/** نسب القص وحدود الصور والفيديو، في config/media. تسري على الموقع والتطبيق. الحقل الفارغ = القيمة المعتادة. */
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Loader2 } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { db } from "@/lib/firebase";
import { KINDS, MEDIA_KINDS, parseRatio, type MediaKind } from "@/lib/media/kinds";
import {
  NO_SETTINGS, PHOTO_BOUNDS, VIDEO_HEIGHTS, VIDEO_KINDS, VIDEO_LABELS, readSettings, videoBounds, type MediaSettings, type VideoKind,
} from "@/lib/media/limits";
import { ActionBar, Notice, Skeleton, api, cardClass, fieldClass } from "./bits";

const CHOICES = ["1:1", "4:3", "3:2", "16:9", "2:1", "4:5", "3:4", "9:16"];
const defaults = Object.fromEntries(MEDIA_KINDS.map((k) => [k, KINDS[k].ratio])) as Record<MediaKind, string>;

/** ما في الحقول، نصاً كما كُتب. */
interface Form {
  ratios: Record<string, string>;
  photos: Record<string, Record<string, string>>;
  videos: Record<string, Record<string, string>>;
  appSizes: boolean;
}
const texts = (v: object = {}) => Object.fromEntries(Object.entries(v).map(([k, n]) => [k, String(n)]));
const toForm = (s: MediaSettings): Form => ({
  ratios: { ...defaults, ...s.ratios },
  photos: Object.fromEntries(MEDIA_KINDS.map((k) => [k, texts(s.photos[k])])),
  videos: Object.fromEntries(VIDEO_KINDS.map((k) => [k, texts(s.videos[k])])),
  appSizes: s.appSizes,
});
const numbers = (group: Form["photos"]) =>
  Object.fromEntries(Object.entries(group).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([, t]) => t.trim()).map(([f, t]) => [f, Number(t)]))]));

function NumberField({ label, unit, value, bounds: [lo, hi], disabled, onChange }: {
  label: string; unit: string; value: string; bounds: readonly [number, number]; disabled: boolean; onChange: (v: string) => void;
}) {
  const n = Number(value);
  const bad = value.trim() !== "" && (!Number.isInteger(n) || n < lo || n > hi);
  return (
    <label className="block min-w-0">
      <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">{label}</span>
      <span className="mt-1 block">
        <input inputMode="numeric" dir="ltr" value={value} disabled={disabled} aria-invalid={bad} placeholder="المعتاد"
          onChange={(e) => onChange(e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/\D/g, "").slice(0, 4))}
          className={`${fieldClass} w-full text-center placeholder:font-normal ${bad ? "!border-rose-500" : ""}`} />
      </span>
      <span className={`mt-0.5 block text-[11px] ${bad ? "font-bold text-rose-700 dark:text-rose-300" : "text-slate-500"}`}>{lo} إلى {hi} {unit}</span>
    </label>
  );
}

export function SettingsTab() {
  const toast = useToast();
  const [saved, setSaved] = useState<Form | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    getDoc(doc(db, "config", "media"))
      .then((s) => {
        const now = toForm(readSettings(s.data()));
        setSaved(now);
        setForm(now);
      })
      .catch(() => setFailed(true));
  }, [attempt]);

  if (failed) return <Notice retry={() => setAttempt(attempt + 1)}>تعذّر تحميل الإعدادات.</Notice>;
  if (!saved || !form) return <Skeleton className="h-96" />;

  const set = (group: "photos" | "videos", kind: string, field: string) => (v: string) =>
    setForm({ ...form, [group]: { ...form[group], [kind]: { ...form[group][kind], [field]: v } } });
  const inside = (v: string | undefined, [lo, hi]: readonly [number, number]) => !v || (Number(v) >= lo && Number(v) <= hi);
  const valid =
    MEDIA_KINDS.every((k) => (["side", "quality", "mb"] as const).every((f) => inside(form.photos[k][f], PHOTO_BOUNDS[f]))) &&
    VIDEO_KINDS.every((k) => (["seconds", "mb"] as const).every((f) => inside(form.videos[k][f], videoBounds(k)[f])));
  const payload = (f: Form) => ({ ratios: f.ratios, photos: numbers(f.photos), videos: numbers(f.videos), appSizes: f.appSizes });
  const changed = JSON.stringify(payload(form)) !== JSON.stringify(payload(saved));

  const save = async () => {
    setBusy(true);
    try {
      await api("/api/admin/media-settings", payload(form));
      setSaved(form);
      toast.success("حُفظت الإعدادات. تسري على الملفات الجديدة.");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
        تسري على الملفات الجديدة في الموقع، وفي التطبيق بعد تحديثه. اترك الحقل فارغاً لإبقاء القيمة المعتادة. الملفات المنشورة لا تتغير.
      </p>
      <h2 className="text-base font-black text-slate-900 dark:text-white">الصور</h2>
      <ul className="grid gap-3 xl:grid-cols-2">
        {MEDIA_KINDS.map((k) => {
          const r = parseRatio(form.ratios[k])!;
          return (
            <li key={k} className={`${cardClass} p-4`}>
              <div className="flex items-center gap-3">
                <span className="grid h-11 w-14 shrink-0 place-items-center">
                  <span className="max-h-full max-w-full rounded border-2 border-action-500 bg-brand-50 dark:bg-brand-900/40"
                    style={{ aspectRatio: String(r), ...(r >= 14 / 11 ? { width: "100%" } : { height: "100%" }) }} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-black text-slate-900 dark:text-white">{KINDS[k].label}</span>
                  <span className="block text-xs text-slate-500">{KINDS[k].locked ? "القص ثابت" : "القص اختياري"}</span>
                </span>
                <select dir="ltr" aria-label={`نسبة ${KINDS[k].label}`} value={form.ratios[k]} disabled={busy} className={fieldClass}
                  onChange={(e) => setForm({ ...form, ratios: { ...form.ratios, [k]: e.target.value } })}>
                  {[...new Set([...CHOICES, form.ratios[k]])].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div className="mt-3 grid grid-cols-3 gap-2">
                <NumberField label="أطول ضلع" unit="بكسل" value={form.photos[k].side ?? ""} bounds={PHOTO_BOUNDS.side} disabled={busy} onChange={set("photos", k, "side")} />
                <NumberField label="جودة الضغط" unit="%" value={form.photos[k].quality ?? ""} bounds={PHOTO_BOUNDS.quality} disabled={busy} onChange={set("photos", k, "quality")} />
                <NumberField label="أكبر ملف" unit="MB" value={form.photos[k].mb ?? ""} bounds={PHOTO_BOUNDS.mb} disabled={busy} onChange={set("photos", k, "mb")} />
              </div>
            </li>
          );
        })}
      </ul>
      <h2 className="text-base font-black text-slate-900 dark:text-white">الفيديو</h2>
      <ul className="grid gap-3 xl:grid-cols-2">
        {VIDEO_KINDS.map((k: VideoKind) => (
          <li key={k} className={`${cardClass} p-4`}>
            <span className="block font-black text-slate-900 dark:text-white">{VIDEO_LABELS[k]}</span>
            <div className="mt-3 grid grid-cols-3 gap-2">
              <NumberField label="أطول مدة" unit="ثانية" value={form.videos[k].seconds ?? ""} bounds={videoBounds(k).seconds} disabled={busy} onChange={set("videos", k, "seconds")} />
              <NumberField label="أكبر ملف" unit="MB" value={form.videos[k].mb ?? ""} bounds={videoBounds(k).mb} disabled={busy} onChange={set("videos", k, "mb")} />
              <label className="block min-w-0">
                <span className="block text-xs font-bold text-slate-600 dark:text-slate-300">الدقة بعد الضغط</span>
                <select dir="ltr" value={form.videos[k].height ?? ""} disabled={busy} className={`${fieldClass} mt-1 w-full`} onChange={(e) => set("videos", k, "height")(e.target.value)}>
                  <option value="">المعتاد</option>
                  {VIDEO_HEIGHTS.map((h) => <option key={h} value={h}>{h}p</option>)}
                </select>
              </label>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-xs leading-6 text-slate-600 dark:text-slate-300">«أكبر ملف» هو حجم الملف الذي يختاره المستخدم قبل الضغط.</p>
      <h2 className="text-base font-black text-slate-900 dark:text-white">عرض الصور في التطبيق</h2>
      <label className={`${cardClass} flex cursor-pointer items-start gap-3 p-4`}>
        <input type="checkbox" checked={form.appSizes} disabled={busy} className="mt-1 h-5 w-5 shrink-0 accent-brand-700"
          onChange={(e) => setForm({ ...form, appSizes: e.target.checked })} />
        <span>
          <span className="block font-black text-slate-900 dark:text-white">نسخ أصغر حسب حجم الشاشة</span>
          <span className="block text-xs leading-6 text-slate-600 dark:text-slate-300">
            تفتح الصور أسرع وتستهلك بيانات أقل. عند الإيقاف يعرض التطبيق الصور الأصلية من فتحه التالي.
          </span>
        </span>
      </label>
      <button type="button" disabled={busy} className="btn-ghost min-h-[44px]" onClick={() => setForm({ ...toForm(NO_SETTINGS), appSizes: form.appSizes })}>إعادة القيم المعتادة</button>
      {changed && (
        <ActionBar>
          <span role={valid ? undefined : "alert"} className={`flex-1 text-sm font-bold ${valid ? "text-slate-600 dark:text-slate-300" : "text-rose-700 dark:text-rose-300"}`}>
            {valid ? "تغييرات لم تُحفظ" : "صحّح القيم خارج الحدود."}
          </span>
          <button type="button" disabled={busy} onClick={() => setForm(saved)} className="btn-ghost min-h-[44px]">تراجع</button>
          <button type="button" disabled={!valid || busy} onClick={save} className="btn-primary min-h-[44px]">
            {busy && <Loader2 size={16} className="animate-spin" aria-hidden />} حفظ
          </button>
        </ActionBar>
      )}
    </div>
  );
}
