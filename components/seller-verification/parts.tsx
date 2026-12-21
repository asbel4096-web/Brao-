"use client";

/** F10 — shared pieces for the verification pages: status chip, history, private documents picker. */
import { useEffect, useState } from "react";
import { FileCheck2, FileLock2, Plus, X } from "lucide-react";
import { ACTION_LABELS, LIMITS, STATUS_LABELS, type VStatus } from "@/lib/seller-verification/core";
import { uploadPrivateDoc, watchEvents } from "@/lib/seller-verification/client";

const COLORS: Record<VStatus, string> = {
  verified: "bg-emerald-100 text-emerald-700",
  pending: "bg-amber-100 text-amber-700",
  under_review: "bg-amber-100 text-amber-700",
  rejected: "bg-rose-100 text-rose-700",
  suspended: "bg-rose-100 text-rose-700",
  unverified: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

export function StatusChip({ status }: { status: VStatus }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${COLORS[status]}`}>{STATUS_LABELS[status]}</span>;
}

const date = (t: any) => (t?.toDate ? t.toDate().toLocaleDateString("ar-LY") : "");

export function History({ path }: { path: string }) {
  const [items, setItems] = useState<Record<string, any>[]>([]);
  useEffect(() => watchEvents(path, setItems), [path]);
  if (!items.length) return null;
  return (
    <div className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
      <h2 className="font-black">سجل الطلب</h2>
      <ul className="mt-2 space-y-1 text-sm">
        {items.map((e, i) => (
          <li key={i} className="flex justify-between gap-2">
            <span>{ACTION_LABELS[e.action] ?? e.action}{e.reason ? ` — ${e.reason}` : ""}</span>
            <span className="shrink-0 text-xs text-slate-500">{date(e.at)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function DocsPicker({ folder, paths, onChange, hint }: { folder: string; paths: string[]; onChange: (p: string[]) => void; hint: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const add = async (f: File | undefined) => {
    if (!f) return;
    setBusy(true);
    setError("");
    try {
      onChange([...paths, await uploadPrivateDoc(folder, f)]);
    } catch {
      setError("تعذّر رفع المستند");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-1.5 font-black"><FileLock2 className="h-4 w-4" /> المستندات ({paths.length}/{LIMITS.maxDocs})</h2>
        {paths.length < LIMITS.maxDocs && (
          <label className={`inline-flex cursor-pointer items-center gap-1 text-sm font-bold text-blue-600 ${busy ? "opacity-50" : ""}`}>
            <Plus className="h-4 w-4" /> {busy ? "جارٍ الرفع..." : "إرفاق صورة"}
            <input type="file" accept="image/*" className="hidden" disabled={busy} onChange={(e) => add(e.target.files?.[0])} />
          </label>
        )}
      </div>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
      <ul className="mt-2 space-y-1">
        {paths.map((p, i) => (
          <li key={p} className="flex items-center justify-between text-sm">
            <span className="inline-flex items-center gap-1.5"><FileCheck2 className="h-4 w-4 text-emerald-600" /> مستند {i + 1}</span>
            <button type="button" aria-label="إزالة" onClick={() => onChange(paths.filter((x) => x !== p))}><X className="h-4 w-4" /></button>
          </li>
        ))}
      </ul>
      {error && <p className="mt-1 text-xs text-rose-600">{error}</p>}
      <p className="mt-2 text-xs text-emerald-700">المستندات خاصة: لا يراها إلا فريق المراجعة، ولا تظهر في الموقع أو التطبيق.</p>
    </div>
  );
}
