"use client";

/** نسب قص الصور لكل نوع، في config/media. تسري على الموقع والتطبيق. */
import { useEffect, useState } from "react";
import { doc, getDoc } from "firebase/firestore";
import { Crop, Loader2 } from "lucide-react";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { useToast } from "@/contexts/ToastContext";
import { auth, db } from "@/lib/firebase";
import { KINDS, MEDIA_KINDS, parseRatio, readRatios, type MediaKind } from "@/lib/media/kinds";

const CHOICES = ["1:1", "4:3", "3:2", "16:9", "2:1", "4:5", "3:4", "9:16"];
// القصص والريلز تدخل المحرر في المرحلة الثانية.
const SHOWN = MEDIA_KINDS.filter((k) => k !== "story" && k !== "reel");
const defaults = Object.fromEntries(SHOWN.map((k) => [k, KINDS[k].ratio])) as Record<MediaKind, string>;

function MediaSettings() {
  const toast = useToast();
  const [saved, setSaved] = useState<Record<string, string> | null>(null);
  const [ratios, setRatios] = useState<Record<string, string>>(defaults);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    getDoc(doc(db, "config", "media"))
      .then((s) => {
        const now = { ...defaults, ...Object.fromEntries(Object.entries(readRatios(s.data())).filter(([k]) => k in defaults)) };
        setSaved(now);
        setRatios(now);
      })
      .catch(() => setFailed(true));
  }, []);

  const save = async () => {
    setBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/admin/media-settings", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token || ""}` },
        body: JSON.stringify({ ratios }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.ok) throw new Error(json.error || "تعذّر الحفظ");
      setSaved(ratios);
      toast.success("حُفظت النسب. تسري على الصور الجديدة.");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "تعذّر الحفظ");
    } finally {
      setBusy(false);
    }
  };

  if (failed) return <p role="alert" className="card p-6 font-bold text-rose-700">تعذّر تحميل الإعدادات. حدّث الصفحة.</p>;
  if (!saved) return <div className="h-64 animate-pulse rounded-3xl bg-slate-200 dark:bg-slate-800" />;
  const changed = SHOWN.some((k) => saved[k] !== ratios[k]);

  return (
    <div className="space-y-4" dir="rtl">
      <h1 className="flex items-center gap-2 text-xl font-black text-slate-900 dark:text-white sm:text-2xl">
        <Crop size={20} className="text-brand-600 dark:text-brand-300" /> نسب الصور
      </h1>
      <p className="text-sm leading-6 text-slate-600 dark:text-slate-300">
        النسبة التي يقترحها محرر الصور لكل قسم. الصور المنشورة لا تتغير.
      </p>
      <div className="divide-y divide-slate-100 overflow-hidden rounded-3xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900">
        {SHOWN.map((k) => (
          <label key={k} className="flex items-center gap-4 p-3 sm:px-5">
            <span className="grid h-12 w-16 shrink-0 place-items-center">
              <span className="max-h-full max-w-full rounded border-2 border-orange-500 bg-brand-50 dark:bg-brand-900/40"
                style={{ aspectRatio: String(parseRatio(ratios[k])), ...(parseRatio(ratios[k])! >= 4 / 3 ? { width: "100%" } : { height: "100%" }) }} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-black text-slate-900 dark:text-white">{KINDS[k].label}</span>
              <span className="block text-xs text-slate-500">{KINDS[k].locked ? "القص ثابت" : "القص اختياري"}</span>
            </span>
            <select dir="ltr" value={ratios[k]} disabled={busy} onChange={(e) => setRatios({ ...ratios, [k]: e.target.value })}
              className="h-11 rounded-xl border border-slate-200 bg-white px-3 font-black dark:border-slate-700 dark:bg-slate-950">
              {[...new Set([...CHOICES, ratios[k]])].map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </label>
        ))}
      </div>
      <div className="flex gap-2">
        <button type="button" disabled={!changed || busy} onClick={save}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-brand-700 px-6 font-black text-white disabled:opacity-50">
          {busy && <Loader2 size={16} className="animate-spin" />} حفظ
        </button>
        <button type="button" disabled={busy} onClick={() => setRatios(defaults)} className="btn-ghost">النسب الافتراضية</button>
      </div>
    </div>
  );
}

export default function MediaSettingsPage() {
  return (
    <AdminPermissionGate permission="content.edit" label="إدارة نسب الصور">
      <MediaSettings />
    </AdminPermissionGate>
  );
}
