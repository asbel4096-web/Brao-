"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Download, Printer } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { useFinanceError } from "@/components/admin/modules/finance/use-finance-error";
import { statusLabel } from "@/lib/wallet/recharge";
import {
  rechargeCardsExport, rechargeCardsList, rechargeCardsSummary, type RechargeCardFilters, type RechargeCardRow,
} from "@/lib/wallet/recharge-callables";
import {
  EXPORT_MAX, FILE_STARTED, filtersText, libyaDay, libyaMinute, loadUpTo, money, narrowSummary, num, REPORT_MAX, saveFile, summaryOfRows, XLSX_TYPE, type RechargeSummary,
} from "@/lib/wallet/recharge-admin";
import { DenominationTable } from "./summary";
import { LoadError, Note, plainButton, primaryButton, Spinner, useAction } from "./ui";

type Loaded = { rows: RechargeCardRow[]; more: boolean; totals: RechargeSummary; atMs: number };

/**
 * The print-styled report: totals and cards of the filters in the address. White paper in both themes:
 * its colours are fixed values, because globals.css changes the named ones in dark mode.
 */
export function RechargeReport({ filters }: { filters: RechargeCardFilters | null }) {
  const { report, dialog } = useFinanceError();
  return (
    <div className="space-y-4" dir="rtl">
      {filters ? <ReportOf filters={filters} report={report} /> : (
        <>
          <Note tone="rose">رابط التقرير غير صحيح. افتح التقرير من صفحة بطاقات الشحن.</Note>
          <Back />
        </>
      )}
      {dialog}
    </div>
  );
}

const Back = () => (
  <Link href="/admin/recharge-cards" prefetch={false} className={plainButton}>
    <ArrowRight size={14} aria-hidden />
    بطاقات الشحن
  </Link>
);

function ReportOf({ filters, report }: { filters: RechargeCardFilters; report: (e: unknown) => void }) {
  const toast = useToast();
  const exporting = useAction(report);
  const { denomination, status, batchId } = filters;
  const [loaded, setLoaded] = useState<Loaded | "failed" | null>(null);
  const [progress, setProgress] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const latest = useRef(report);
  latest.current = report;

  useEffect(() => {
    let here = true;
    setLoaded(null);
    setProgress(0);
    const wanted = { denomination, status, batchId };
    (async () => {
      const atMs = Date.now();
      const cards = await loadUpTo<RechargeCardRow>(
        (cursor) => rechargeCardsList({ kind: "cards", ...wanted, cursor }),
        REPORT_MAX,
        (n) => {
          if (here) setProgress(n);
          return here;
        },
      );
      if (!cards) return;
      // The server's totals have no batch filter; all cards of a batch are in the rows (at most 1,000).
      const totals = batchId ? summaryOfRows(cards.rows) : narrowSummary(await rechargeCardsSummary({}), wanted);
      if (here) setLoaded({ ...cards, totals, atMs });
    })().catch((e) => {
      if (!here) return;
      setLoaded("failed");
      latest.current(e);
    });
    return () => {
      here = false;
    };
  }, [denomination, status, batchId, attempt]);

  const exportExcel = () =>
    exporting.run(async () => {
      saveFile(await rechargeCardsExport(filters), XLSX_TYPE);
      toast.success(FILE_STARTED);
    });

  const ready = loaded !== null && loaded !== "failed";
  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <Back />
        <button type="button" onClick={() => void exportExcel()} disabled={exporting.busy} className={`${plainButton} ms-auto`}>
          {exporting.busy ? <Spinner /> : <Download size={14} aria-hidden />}
          {exporting.busy ? "جارٍ التصدير..." : "تصدير Excel"}
        </button>
        <button type="button" onClick={() => window.print()} disabled={!ready} className={primaryButton}>
          <Printer size={14} aria-hidden />
          طباعة أو حفظ PDF
        </button>
      </div>
      {loaded === null && (
        <p role="status" className="flex items-center justify-center gap-2 rounded-2xl bg-white p-10 text-sm font-bold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
          <Spinner />
          جارٍ تجهيز التقرير{progress > 0 && `، ${num(progress)} بطاقة`}
        </p>
      )}
      {loaded === "failed" && <LoadError text="تعذّر تجهيز التقرير" onRetry={() => setAttempt((n) => n + 1)} />}
      {ready && <Paper filters={filters} {...loaded} />}
    </>
  );
}

function Paper({ filters, rows, more, totals, atMs }: Loaded & { filters: RechargeCardFilters }) {
  const cell = "border-b border-[#cbd5e1] px-1.5 py-1.5 align-top";
  return (
    <article className="recharge-report rounded-2xl border border-[#e2e8f0] bg-[#ffffff] p-4 text-[12px] leading-5 text-[#0f172a] shadow-sm sm:p-6">
      <header className="flex items-center gap-4 border-b-2 border-[#1e40af] pb-3">
        {/* The logo is drawn for a dark background. */}
        <span className="shrink-0 rounded-xl bg-[#071226] px-3 py-2">
          {/* eslint-disable-next-line @next/next/no-img-element -- printed: it must not wait to be scrolled to */}
          <img src="/brand/bratsho-logo.png" alt="براتشو كار" width={108} height={40} />
        </span>
        <div className="min-w-0">
          <h1 className="text-lg font-black">تقرير بطاقات الشحن</h1>
          <p>تاريخ التقرير: <bdi dir="ltr">{libyaMinute(atMs)}</bdi> بتوقيت ليبيا</p>
          <p className="font-bold">{filtersText(filters)}</p>
        </div>
      </header>

      <h2 className="mb-1 mt-4 text-sm font-black">الإجماليات</h2>
      <div className="report-scroll overflow-x-auto">
        <DenominationTable summary={totals} states={filters.status ? [filters.status] : undefined} className="min-w-[620px] text-[11px]" />
      </div>

      <h2 className="mb-1 mt-5 text-sm font-black">البطاقات</h2>
      {more && (
        <p className="mb-2 rounded-lg border border-[#f59e0b] bg-[#fffbeb] px-3 py-2 font-bold">
          يعرض هذا الجدول أول {num(REPORT_MAX)} بطاقة فقط، ويوجد غيرها. ملف Excel يتسع حتى {num(EXPORT_MAX)} بطاقة، فإن زادت فضيّق التصفية. الإجماليات أعلاه تشمل الكل.
        </p>
      )}
      {rows.length === 0 ? (
        <p className="py-6 text-center font-bold">لا توجد بطاقات تطابق التصفية</p>
      ) : (
        <div className="report-scroll overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-right text-[10.5px] tabular-nums">
            <thead>
              <tr>
                {["الرقم التسلسلي", "القيمة", "الحالة", "صالحة حتى", "تاريخ الاستخدام", "المستخدم", "رقم العملية"].map((h) => (
                  <th key={h} scope="col" className="border-b-2 border-[#64748b] bg-[#f1f5f9] px-1.5 py-1.5 font-black">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.serial}>
                  <td className={cell}><bdi dir="ltr" className="whitespace-nowrap font-mono">{c.serial}</bdi></td>
                  <td className={`${cell} whitespace-nowrap`}>{money(c.denomination)}</td>
                  <td className={`${cell} whitespace-nowrap`}>{statusLabel(c.status)}</td>
                  <td className={cell}><bdi dir="ltr">{libyaDay(c.expiresAtMs)}</bdi></td>
                  <td className={cell}>{c.redeemedAtMs !== null && <bdi dir="ltr" className="whitespace-nowrap">{libyaMinute(c.redeemedAtMs)}</bdi>}</td>
                  <td className={`${cell} max-w-[130px] break-words`}><bdi>{c.redeemedByName || c.redeemedBy}</bdi></td>
                  <td className={cell}><bdi dir="ltr" className="break-all font-mono text-[9.5px]">{c.txId}</bdi></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-3 font-bold">عدد البطاقات في الجدول: {num(rows.length)}</p>
    </article>
  );
}
