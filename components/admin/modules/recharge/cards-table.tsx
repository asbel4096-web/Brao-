"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { Download, FileText, Search, X } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { statusLabel } from "@/lib/wallet/recharge";
import {
  rechargeCardDisable,
  rechargeCardsExport,
  rechargeCardsList,
  type RechargeCardFilters,
  type RechargeCardRow,
  type RechargeCardStatus,
} from "@/lib/wallet/recharge-callables";
import {
  CARD_STATUSES,
  DENOMINATIONS,
  FILE_STARTED,
  filtersText,
  libyaDay,
  libyaMinute,
  ltr,
  money,
  NO_FILTERS,
  parseBatchIdInput,
  parseSerialInput,
  reportQuery,
  saveFile,
  XLSX_TYPE,
} from "@/lib/wallet/recharge-admin";
import { DisableDialog } from "./disable-dialog";
import {
  cardClass, Empty, inputClass, labelClass, LoadError, MoreButton, Pill, plainButton, Skeleton, Spinner, useAction, usePagedList, type Report,
} from "./ui";

type Query = { filters: RechargeCardFilters; serial: string | null };

const TONES: Record<RechargeCardStatus, "slate" | "emerald" | "amber" | "rose" | "brand"> = {
  inactive: "slate", unused: "emerald", redeemed: "brand", disabled: "rose", expired: "amber",
};
export const CardStatusPill = ({ status }: { status: RechargeCardStatus }) => <Pill tone={TONES[status]}>{statusLabel(status)}</Pill>;

const canDisable = (c: RechargeCardRow) => c.status !== "redeemed" && c.status !== "disabled";

/** The cards: filters, serial search, Excel, the report, and disabling one card. */
export function CardsTable({
  filters,
  onFilters,
  onChanged,
  round,
  onBusy,
  report,
}: {
  filters: RechargeCardFilters;
  onFilters: (f: RechargeCardFilters) => void;
  /** A card changed: the totals are out of date. */
  onChanged: () => void;
  round: number;
  onBusy: (busy: boolean) => void;
  report: Report;
}) {
  const toast = useToast();
  const [serial, setSerial] = useState<string | null>(null);
  const [disabling, setDisabling] = useState<RechargeCardRow | null>(null);
  const exporting = useAction(report);
  const { list, state } = usePagedList<Query, RechargeCardRow>(
    (q, cursor) => rechargeCardsList({ kind: "cards", ...q.filters, serial: q.serial, cursor }),
    report,
    (c) => c.serial,
    round,
    onBusy,
  );
  const reload = () => void list.load({ filters, serial });
  useEffect(() => void list.load({ filters, serial }), [list, filters, serial]);

  const exportExcel = () =>
    exporting.run(async () => {
      saveFile(await rechargeCardsExport(filters), XLSX_TYPE);
      toast.success(FILE_STARTED);
    });

  const disable = async (reason: string) => {
    if (!disabling) return;
    try {
      await rechargeCardDisable({ serial: disabling.serial, reason });
      list.patch((c) => (c.serial === disabling.serial ? { ...c, status: "disabled", disabledReason: reason } : c));
      setDisabling(null);
      toast.success("تم إيقاف البطاقة");
    } finally {
      // Also after an error: the card may have been used or disabled meanwhile.
      void list.refresh();
      onChanged();
    }
  };

  const filtered = serial !== null || filtersText(filters) !== filtersText(NO_FILTERS);

  return (
    <div className="space-y-3">
      <Filters filters={filters} onFilters={onFilters} serial={serial} onSerial={setSerial} />

      <div className="flex flex-wrap items-center gap-2">
        {/* A serial finds one card, so it is not part of the file or the report. */}
        <p className="min-w-0 flex-1 basis-40 text-[12px] font-bold text-slate-600 dark:text-slate-300">
          التصدير والتقرير: {filtersText(filters)}
        </p>
        <button type="button" onClick={() => void exportExcel()} disabled={exporting.busy} className={plainButton}>
          {exporting.busy ? <Spinner /> : <Download size={14} aria-hidden />}
          {exporting.busy ? "جارٍ التصدير..." : "تصدير Excel"}
        </button>
        <Link href={`/admin/recharge-cards/report${reportQuery(filters)}`} prefetch={false} className={plainButton}>
          <FileText size={14} aria-hidden />
          تقرير PDF
        </Link>
      </div>

      {state.status === "loading" ? (
        <Skeleton />
      ) : state.status === "failed" ? (
        <LoadError text="تعذّر تحميل البطاقات" onRetry={reload} />
      ) : state.items.length === 0 ? (
        <Empty text={filtered ? "لا توجد بطاقات تطابق البحث" : "لا توجد بطاقات بعد. أنشئ أول دفعة من «الدفعات»."} />
      ) : (
        <>
          <WideTable cards={state.items} onDisable={setDisabling} />
          <ul className="space-y-2 xl:hidden">
            {state.items.map((c) => (
              <li key={c.serial} className={`${cardClass} p-3.5`}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Serial value={c.serial} />
                  <CardStatusPill status={c.status} />
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-[13px]">
                  <Item label="القيمة">{money(c.denomination)}</Item>
                  <Item label="صالحة حتى"><Ltr>{libyaDay(c.expiresAtMs)}</Ltr></Item>
                  <Item label="الدفعة"><Ltr>{c.batchId}</Ltr></Item>
                  {c.redeemedAtMs !== null && <Item label="تاريخ الاستخدام"><Ltr>{libyaMinute(c.redeemedAtMs)}</Ltr></Item>}
                  {c.redeemedBy && <Item label="المستخدم"><UserLink card={c} /></Item>}
                  {c.txId && <Item label="رقم العملية"><Tx id={c.txId} /></Item>}
                  {c.disabledReason && <Item label="سبب الإيقاف" wide>{c.disabledReason}</Item>}
                </dl>
                {canDisable(c) && <DisableButton card={c} onClick={() => setDisabling(c)} />}
              </li>
            ))}
          </ul>
          {state.hasMore && <MoreButton busy={state.loadingMore || state.refreshing} onClick={() => void list.more()} />}
        </>
      )}

      {disabling && (
        <DisableDialog
          title="إيقاف هذه البطاقة؟"
          subtitle={<><Ltr>{disabling.serial}</Ltr>، {money(disabling.denomination)}</>}
          text="الإيقاف نهائي ولا يمكن التراجع عنه. لن تُقبل هذه البطاقة بعده."
          onSubmit={disable}
          onClose={() => setDisabling(null)}
          report={report}
        />
      )}
    </div>
  );
}

function Filters({
  filters,
  onFilters,
  serial,
  onSerial,
}: {
  filters: RechargeCardFilters;
  onFilters: (f: RechargeCardFilters) => void;
  serial: string | null;
  onSerial: (s: string | null) => void;
}) {
  const [serialText, setSerialText] = useState(serial ?? "");
  const [batchText, setBatchText] = useState(filters.batchId ?? "");
  const [problem, setProblem] = useState<"serial" | "batch" | null>(null);
  useEffect(() => setBatchText(filters.batchId ?? ""), [filters.batchId]);

  // Only a well-formed number leaves the page: a PIN typed here by mistake is not sent.
  const search = (e: FormEvent) => {
    e.preventDefault();
    const newSerial = serialText.trim() ? parseSerialInput(serialText) : null;
    const batchId = batchText.trim() ? parseBatchIdInput(batchText) : null;
    if (serialText.trim() && !newSerial) return setProblem("serial");
    if (batchText.trim() && !batchId) return setProblem("batch");
    setProblem(null);
    if (newSerial) setSerialText(newSerial);
    onSerial(newSerial);
    if (batchId !== (filters.batchId ?? null)) onFilters({ ...filters, batchId });
  };
  const clear = () => {
    setSerialText("");
    setBatchText("");
    setProblem(null);
    onSerial(null);
    onFilters(NO_FILTERS);
  };
  const any = serialText || batchText || filters.status || filters.denomination;

  return (
    <form onSubmit={search} role="search" aria-label="بحث في البطاقات" className={`${cardClass} grid grid-cols-2 items-end gap-3 p-3.5 lg:grid-cols-[1fr_1fr_1.2fr_1.8fr_auto]`}>
      <label className={labelClass}>
        الحالة
        <select
          value={filters.status ?? ""}
          onChange={(e) => onFilters({ ...filters, status: CARD_STATUSES.find((s) => s === e.target.value) ?? null })}
          className={`${inputClass} mt-1`}
        >
          <option value="">الكل</option>
          {CARD_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
        </select>
      </label>
      <label className={labelClass}>
        القيمة
        <select
          value={filters.denomination ?? ""}
          onChange={(e) => onFilters({ ...filters, denomination: Number(e.target.value) || null })}
          className={`${inputClass} mt-1`}
        >
          <option value="">الكل</option>
          {DENOMINATIONS.map((d) => <option key={d} value={d}>{money(d)}</option>)}
        </select>
      </label>
      <label className={`${labelClass} col-span-2 sm:col-span-1`}>
        رقم الدفعة
        <input
          type="text" dir="ltr" autoComplete="off" spellCheck={false} maxLength={20}
          value={batchText} onChange={(e) => setBatchText(e.target.value)} placeholder="2026-X842"
          aria-invalid={problem === "batch"} aria-describedby={problem === "batch" ? "recharge-search-problem" : undefined}
          className={`${inputClass} mt-1 font-mono`}
        />
      </label>
      <label className={`${labelClass} col-span-2 sm:col-span-1`}>
        الرقم التسلسلي
        <input
          type="text" dir="ltr" autoComplete="off" spellCheck={false} maxLength={30}
          value={serialText} onChange={(e) => setSerialText(e.target.value)} placeholder="BC-2026-X842-0104"
          aria-invalid={problem === "serial"} aria-describedby={problem === "serial" ? "recharge-search-problem" : undefined}
          className={`${inputClass} mt-1 font-mono`}
        />
      </label>
      <div className="col-span-2 flex gap-2 lg:col-span-1">
        <button type="submit" className={`${plainButton} flex-1`}>
          <Search size={14} aria-hidden />
          بحث
        </button>
        {any && (
          <button type="button" onClick={clear} className={plainButton}>
            <X size={14} aria-hidden />
            مسح
          </button>
        )}
      </div>
      {problem && (
        <p id="recharge-search-problem" role="alert" className="col-span-full text-[13px] font-bold text-rose-700 dark:text-rose-300">
          {problem === "serial" ? "اكتب الرقم التسلسلي كاملاً كما هو مطبوع على البطاقة" : `اكتب رقم الدفعة كاملاً، مثل ${ltr("2026-X842")}`}
        </p>
      )}
    </form>
  );
}

function WideTable({ cards, onDisable }: { cards: RechargeCardRow[]; onDisable: (c: RechargeCardRow) => void }) {
  return (
    <div className={`${cardClass} hidden overflow-x-auto xl:block`}>
      <table className="w-full text-right text-[13px] text-slate-800 dark:text-slate-100">
        <thead className="text-xs text-slate-600 dark:text-slate-300">
          <tr className="border-b border-slate-200 dark:border-slate-800">
            {["الرقم التسلسلي", "القيمة", "الحالة", "الدفعة", "صالحة حتى", "تاريخ الاستخدام", "المستخدم", "رقم العملية"].map((h) => (
              <th key={h} scope="col" className="whitespace-nowrap px-3 py-3 font-black">{h}</th>
            ))}
            <th scope="col" className="px-3 py-3"><span className="sr-only">إجراء</span></th>
          </tr>
        </thead>
        <tbody>
          {cards.map((c) => (
            <tr key={c.serial} className="border-b border-slate-100 last:border-0 dark:border-slate-800/70">
              <td className="px-3 py-2.5"><Serial value={c.serial} /></td>
              <td className="whitespace-nowrap px-3 py-2.5 font-bold tabular-nums">{money(c.denomination)}</td>
              <td className="px-3 py-2.5">
                <CardStatusPill status={c.status} />
                {c.disabledReason && <span className="mt-1 block max-w-[180px] break-words text-[12px] text-slate-600 dark:text-slate-300">{c.disabledReason}</span>}
              </td>
              <td className="px-3 py-2.5"><Ltr>{c.batchId}</Ltr></td>
              <td className="px-3 py-2.5"><Ltr>{libyaDay(c.expiresAtMs)}</Ltr></td>
              <td className="px-3 py-2.5">{c.redeemedAtMs === null ? "—" : <Ltr>{libyaMinute(c.redeemedAtMs)}</Ltr>}</td>
              <td className="max-w-[160px] px-3 py-2.5">{c.redeemedBy ? <UserLink card={c} /> : "—"}</td>
              <td className="max-w-[140px] px-3 py-2.5">{c.txId ? <Tx id={c.txId} /> : "—"}</td>
              <td className="px-2 py-1.5">{canDisable(c) && <DisableButton card={c} onClick={() => onDisable(c)} compact />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Ltr = ({ children }: { children: string }) => <bdi dir="ltr" className="whitespace-nowrap tabular-nums">{children}</bdi>;
const Serial = ({ value }: { value: string }) => (
  <bdi dir="ltr" className="whitespace-nowrap font-mono text-[13px] font-bold text-slate-900 dark:text-white">{value}</bdi>
);
const Tx = ({ id }: { id: string }) => <bdi dir="ltr" className="block break-all font-mono text-[12px]">{id}</bdi>;

function UserLink({ card }: { card: RechargeCardRow }) {
  return (
    <Link href={`/admin/wallet/${card.redeemedBy}`} prefetch={false} className="font-bold text-brand-700 underline-offset-4 hover:underline dark:text-brand-300">
      <bdi className="break-words">{card.redeemedByName || card.redeemedBy}</bdi>
    </Link>
  );
}

function Item({ label, wide, children }: { label: string; wide?: boolean; children: React.ReactNode }) {
  return (
    <div className={`min-w-0 ${wide ? "col-span-2" : ""}`}>
      <dt className="text-[12px] text-slate-600 dark:text-slate-400">{label}</dt>
      <dd className="break-words font-bold text-slate-900 dark:text-white">{children}</dd>
    </div>
  );
}

function DisableButton({ card, onClick, compact }: { card: RechargeCardRow; onClick: () => void; compact?: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`إيقاف البطاقة ${ltr(card.serial)}`}
      className={`min-h-[40px] rounded-xl px-3 text-[13px] font-black text-rose-700 transition hover:bg-rose-50 dark:text-rose-300 dark:hover:bg-rose-900/20 ${compact ? "" : "mt-2 border border-rose-200 dark:border-rose-900/60"}`}
    >
      إيقاف
    </button>
  );
}
