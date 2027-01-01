"use client";

/** تقدّم رفع الصور: «الصورة 3 من 8». عند انقطاع الإنترنت يستأنف Firebase الرفع وحده. */
import { useEffect, useState } from "react";

export function UploadProgress({ done, total, className = "" }: { done: number; total: number; className?: string }) {
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    const read = () => setOffline(!navigator.onLine);
    read();
    window.addEventListener("online", read);
    window.addEventListener("offline", read);
    return () => {
      window.removeEventListener("online", read);
      window.removeEventListener("offline", read);
    };
  }, []);
  if (!total) return null;
  const label = offline
    ? "انقطع الإنترنت. يكمل الرفع عند عودته."
    : done < total
      ? `جارٍ رفع الصورة ${done + 1} من ${total}`
      : "جارٍ حفظ الإعلان...";
  return (
    <div className={className}>
      <p role="status" className="mb-1.5 text-center text-xs font-black text-slate-700 dark:text-slate-200">{label}</p>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={total} aria-valuenow={done} className="h-2 overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
        <div className={`h-full rounded-full transition-[width] ${offline ? "bg-orange-500" : "bg-brand-600"}`} style={{ width: `${(Math.max(done, 0.3) / total) * 100}%` }} />
      </div>
    </div>
  );
}
