"use client";

/** حالة آخر فحص وزر فحص جديد. الصفحة تطلب الخطوات واحدة بعد الأخرى ما دامت مفتوحة. */
import { useEffect, useRef, useState } from "react";
import { Loader2, ScanSearch } from "lucide-react";
import { AdminDialog } from "@/components/admin/ui/admin-dialog";
import { useToast } from "@/contexts/ToastContext";
import type { Overview } from "@/lib/media-admin/core";
import type { ScanProgress } from "@/lib/media-admin/scan";
import { ApiError, api, cardClass, dateTime, num } from "./bits";

export interface OverviewReply {
  scan: ScanProgress | null;
  index: { readTime: number; finished: number; docs: number; overview: Overview } | null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const PHASES = { files: "قراءة قائمة الملفات", docs: "البحث عن ارتباطات الملفات", users: "مراجعة صور الحسابات", done: "اكتمل" };

export function ScanBar({ reply, onDone }: { reply: OverviewReply; onDone: () => void }) {
  const toast = useToast();
  const [scan, setScan] = useState<ScanProgress | null>(null);
  const [asking, setAsking] = useState<{ docs: number | null } | "loading" | null>(null);
  const running = useRef("");

  const run = async (first: ScanProgress) => {
    if (running.current) return;
    running.current = first.id;
    setScan(first);
    let failures = 0;
    while (running.current === first.id) {
      try {
        const r = await api<{ scan?: ScanProgress; busy?: boolean }>("/api/admin/media/scan", { action: "step", id: first.id });
        failures = 0;
        if (running.current !== first.id) return;
        if (r.scan) setScan(r.scan);
        if (r.busy) await wait(3000); // صفحة أخرى تكمل الفحص نفسه
        if (r.scan?.phase !== "done") continue;
        toast.success("اكتمل الفحص.");
      } catch (e) {
        if (running.current !== first.id) return;
        const gone = e instanceof ApiError && e.status === 410;
        if (!gone && ++failures < 4) {
          await wait(2000 * failures);
          continue;
        }
        toast.error((e as Error).message);
      }
      running.current = "";
      setScan(null);
      onDone();
    }
  };

  // فحص بدأ قبل فتح الصفحة يُكمَل. عند مغادرتها يتوقف، ويُكمَل عند العودة خلال ربع ساعة.
  const pending = reply.scan;
  useEffect(() => {
    if (pending) void run(pending);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pending?.id]);
  useEffect(() => () => void (running.current = ""), []);

  const ask = async () => {
    setAsking("loading");
    try {
      setAsking(await api<{ docs: number | null }>("/api/admin/media?view=cost"));
    } catch (e) {
      setAsking(null);
      toast.error((e as Error).message);
    }
  };
  const start = async () => {
    setAsking(null);
    try {
      void run((await api<{ scan: ScanProgress }>("/api/admin/media/scan", { action: "start" })).scan);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const cancel = async () => {
    const id = running.current;
    running.current = "";
    setScan(null);
    await api("/api/admin/media/scan", { action: "cancel", id }).catch(() => {});
  };

  const part = scan?.expected && scan.phase !== "files" ? Math.min(99, Math.round((scan.docs / scan.expected) * 100)) : null;
  return (
    <section aria-label="فحص التخزين" className={`${cardClass} flex flex-wrap items-center gap-x-4 gap-y-3 p-4`}>
      <div className="min-w-0 flex-1 basis-64">
        {scan ? (
          <div aria-live="polite">
            <p className="text-sm font-black text-slate-900 dark:text-white">
              {PHASES[scan.phase]}{part !== null && <bdi dir="ltr" className="ms-2 tabular-nums">{part}%</bdi>}
            </p>
            <div role="progressbar" aria-label="تقدّم الفحص" aria-valuemin={0} aria-valuemax={100} aria-valuenow={part ?? undefined}
              className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
              <div className={`h-full rounded-full bg-action-500 transition-[width] ${part === null ? "w-1/4 animate-pulse" : ""}`}
                style={part === null ? undefined : { width: `${part}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300">
              {num(scan.files)} ملف · {num(scan.docs)} سجل. أبقِ الصفحة مفتوحة حتى يكتمل.
            </p>
          </div>
        ) : reply.index ? (
          <>
            <p className="text-sm font-black text-slate-900 dark:text-white">آخر فحص: {dateTime(reply.index.readTime)}</p>
            <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">ما رُفع أو تغيّر بعده لا يظهر هنا حتى الفحص التالي.</p>
          </>
        ) : (
          <p className="text-sm font-black text-slate-900 dark:text-white">لم يُفحص التخزين بعد.</p>
        )}
      </div>
      {scan ? (
        <button type="button" onClick={cancel} className="btn-secondary min-h-[44px]">إلغاء الفحص</button>
      ) : (
        <button type="button" onClick={ask} disabled={asking === "loading"} className="btn-primary min-h-[44px]">
          {asking === "loading" ? <Loader2 size={17} className="animate-spin" aria-hidden /> : <ScanSearch size={17} aria-hidden />}
          فحص التخزين
        </button>
      )}
      {asking && asking !== "loading" && (
        <AdminDialog title="فحص التخزين" onClose={() => setAsking(null)}>
          <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">
            يقرأ الفحص سجلات قاعدة البيانات كلها ليعرف أين يُستخدم كل ملف.{" "}
            {asking.docs === null ? "تعذّر حساب عدد القراءات الآن." : <>سيستهلك نحو <b className="tabular-nums">{num(asking.docs)}</b> قراءة من حساب Firebase.</>}{" "}
            لا يغيّر الفحص شيئاً ولا يحذف شيئاً.
          </p>
          <div className="mt-5 flex gap-2">
            <button type="button" onClick={start} className="btn-primary">ابدأ الفحص</button>
            <button type="button" onClick={() => setAsking(null)} className="btn-ghost">إلغاء</button>
          </div>
        </AdminDialog>
      )}
    </section>
  );
}
