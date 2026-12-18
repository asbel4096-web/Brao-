"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { collection, getDocs, limit, orderBy, query } from "firebase/firestore";
import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  Coins,
  CreditCard,
  Lock,
  RefreshCw,
  Search,
  ShoppingBag,
  Wallet as WalletIcon,
  X,
  XCircle,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { formatBC } from "@/lib/wallet/types";
import {
  ALERT_TYPE_LABELS,
  SERVICE_LABELS,
  SUMMARY_DAYS,
  type SummaryDays,
  type WalletSummary,
  closeNoteError,
  reasonError,
} from "@/lib/wallet/admin-finance";
import {
  type AdjustRequestItem,
  type AlertItem,
  listAwaitingAdjusts,
  listOpenAlerts,
  walletAdjustApprove,
  walletAdjustReject,
  walletAdminSummary,
  walletCloseAlert,
} from "@/lib/wallet/admin-callables";
import { FinanceGate } from "@/components/admin/modules/finance/finance-gate";
import { useFinanceError } from "@/components/admin/modules/finance/use-finance-error";
import { AdjustForm } from "@/components/admin/modules/finance/adjust-form";
import { AwaitingBadge } from "@/components/admin/modules/finance/awaiting-badge";

/**
 * المركز المالي (Wallet Task 10b, 2026-12-18): KPI from walletAdminSummary (1/7/30 days), open
 * alerts (walletAdminList + walletCloseAlert), adjusts awaiting a second approver
 * (walletAdjustApprove / walletAdjustReject), the manual adjust form (walletAdjust), and the users
 * list that opens /admin/wallet/[uid]. Money staff only (super_admin, admin).
 */

export default function AdminWalletPage() {
  return (
    <FinanceGate>
      <FinanceCenter />
    </FinanceGate>
  );
}

/** A load that can fail: a failed read is never shown as an empty list. */
type Loadable<T> = { status: "loading" } | { status: "failed" } | { status: "ok"; data: T };
type Paged<T> = { items: T[]; more: boolean };
const LOADING = { status: "loading" } as const;
const FAILED = { status: "failed" } as const;

const DAY_LABELS: Record<SummaryDays, string> = { 1: "24 ساعة", 7: "7 أيام", 30: "30 يوماً" };

const fmtDate = (ms: number | null) =>
  ms
    ? new Date(ms).toLocaleString("ar-LY", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })
    : "";

function FinanceCenter() {
  const { user } = useAuth();
  const myUid = user?.uid ?? null;
  const { report, dialog } = useFinanceError();
  const [days, setDays] = useState<SummaryDays>(1);
  const [summary, setSummary] = useState<Loadable<WalletSummary>>(LOADING);
  const [alerts, setAlerts] = useState<Loadable<Paged<AlertItem>>>(LOADING);
  const [adjusts, setAdjusts] = useState<Loadable<Paged<AdjustRequestItem>>>(LOADING);
  const [closing, setClosing] = useState<AlertItem | null>(null);
  const [rejecting, setRejecting] = useState<AdjustRequestItem | null>(null);
  // Only the latest summary request may set the tiles (switching 1/7/30 quickly).
  const summaryReq = useRef(0);

  const loadSummary = useCallback(
    (d: SummaryDays) => {
      const id = ++summaryReq.current;
      setSummary(LOADING);
      walletAdminSummary({ days: d }).then(
        (data) => {
          if (id === summaryReq.current) setSummary({ status: "ok", data });
        },
        (e) => {
          if (id !== summaryReq.current) return;
          setSummary(FAILED);
          report(e);
        }
      );
    },
    [report]
  );

  const loadAlerts = useCallback(() => {
    setAlerts(LOADING);
    listOpenAlerts().then(
      (p) => setAlerts({ status: "ok", data: { items: p.items, more: p.nextCursor !== null } }),
      (e) => {
        setAlerts(FAILED);
        report(e);
      }
    );
  }, [report]);

  const loadAdjusts = useCallback(() => {
    setAdjusts(LOADING);
    listAwaitingAdjusts().then(
      (p) => setAdjusts({ status: "ok", data: { items: p.items, more: p.nextCursor !== null } }),
      (e) => {
        setAdjusts(FAILED);
        report(e);
      }
    );
  }, [report]);

  useEffect(() => loadSummary(days), [days, loadSummary]);
  useEffect(() => loadAlerts(), [loadAlerts]);
  useEffect(() => loadAdjusts(), [loadAdjusts]);

  const refreshAll = () => {
    loadSummary(days);
    loadAlerts();
    loadAdjusts();
  };

  return (
    <div className="space-y-5" dir="rtl">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-action-50 text-action-700 dark:bg-action-900/30 dark:text-action-300">
          <WalletIcon size={20} strokeWidth={2.2} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">المركز المالي</h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            الأرصدة، التنبيهات، الموافقات الثانية، والتعديل اليدوي.
          </p>
        </div>
        <button
          type="button"
          onClick={refreshAll}
          aria-label="تحديث"
          className="grid h-9 w-9 place-items-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
        >
          <RefreshCw size={15} />
        </button>
      </header>

      {/* Period switch */}
      <div className="flex gap-1.5" role="tablist" aria-label="المدة">
        {SUMMARY_DAYS.map((d) => (
          <button
            key={d}
            type="button"
            role="tab"
            aria-selected={days === d}
            onClick={() => setDays(d)}
            className={`rounded-full px-3.5 py-1.5 text-[12px] font-black transition ${
              days === d
                ? "bg-action-600 text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            {DAY_LABELS[d]}
          </button>
        ))}
      </div>

      {summary.status === "failed" ? (
        <LoadError text="تعذّر تحميل الملخص" onRetry={() => loadSummary(days)} />
      ) : (
        <KpiGrid summary={summary.status === "ok" ? summary.data : null} />
      )}

      {/* Alerts */}
      <Section title="التنبيهات المفتوحة" count={alerts.status === "ok" ? alerts.data.items.length : undefined}>
        {alerts.status === "loading" ? (
          <Skeleton />
        ) : alerts.status === "failed" ? (
          <LoadError text="تعذّر تحميل التنبيهات" onRetry={loadAlerts} />
        ) : alerts.data.items.length === 0 ? (
          <Empty text="لا توجد تنبيهات مفتوحة" />
        ) : (
          <div className="space-y-2">
            {alerts.data.more && <MoreNote />}
            {alerts.data.items.map((a) => (
              <div
                key={a.id}
                className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-white p-3 dark:border-amber-900/40 dark:bg-slate-900"
              >
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-900/30 dark:text-amber-300">
                  <AlertTriangle size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-slate-900 dark:text-white">
                    {ALERT_TYPE_LABELS[a.type] ?? a.type}
                  </p>
                  <Link href={`/admin/wallet/${a.uid}`} className="font-mono text-[10px] text-brand-700 hover:underline dark:text-brand-300" dir="ltr">
                    {a.uid}
                  </Link>
                  <MetaLine meta={a.meta} />
                  <p className="text-[10px] text-slate-400">{fmtDate(a.createdAtMs)}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setClosing(a)}
                  disabled={a.uid === myUid}
                  title={a.uid === myUid ? "يغلقه موظف آخر" : undefined}
                  className="shrink-0 rounded-xl border border-slate-200 px-3 py-1.5 text-[11px] font-black text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  إغلاق التنبيه
                </button>
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Adjusts awaiting a second approver */}
      <Section title="تعديلات بانتظار موافقة ثانية" count={adjusts.status === "ok" ? adjusts.data.items.length : undefined}>
        {adjusts.status === "loading" ? (
          <Skeleton />
        ) : adjusts.status === "failed" ? (
          <LoadError text="تعذّر تحميل التعديلات" onRetry={loadAdjusts} />
        ) : adjusts.data.items.length === 0 ? (
          <Empty text="لا توجد تعديلات بانتظار موافقة" />
        ) : (
          <div className="space-y-2">
            {adjusts.data.more && <MoreNote />}
            {adjusts.data.items.map((r) => (
              <AdjustRequestRow
                key={r.id}
                req={r}
                myUid={myUid}
                report={report}
                onReject={() => setRejecting(r)}
                onDone={refreshAll}
              />
            ))}
          </div>
        )}
      </Section>

      {/* Manual adjust */}
      <Section title="تعديل رصيد يدوي">
        <AdjustForm report={report} onDone={refreshAll} />
      </Section>

      <UsersList />

      {closing && (
        <TextDialog
          title="إغلاق التنبيه"
          subtitle={ALERT_TYPE_LABELS[closing.type] ?? closing.type}
          label="ملاحظة الإغلاق"
          confirmLabel="إغلاق"
          validate={closeNoteError}
          onClose={() => setClosing(null)}
          onSubmit={async (note) => {
            try {
              const r = await walletCloseAlert({ id: closing.id, note });
              setClosing(null);
              return r.alreadyClosed ? "التنبيه مغلق مسبقاً" : "تم إغلاق التنبيه";
            } finally {
              refreshAll();
            }
          }}
          report={report}
        />
      )}

      {rejecting && (
        <TextDialog
          title="رفض التعديل"
          subtitle={`${formatBC(rejecting.amount)} · ${rejecting.uid}`}
          label="سبب الرفض"
          confirmLabel="تأكيد الرفض"
          validate={reasonError}
          onClose={() => setRejecting(null)}
          onSubmit={async (reason) => {
            await walletAdjustReject({ requestId: rejecting.id, reason });
            setRejecting(null);
            refreshAll();
            return "تم رفض التعديل";
          }}
          report={report}
        />
      )}

      {dialog}
    </div>
  );
}

// ============================================================
// KPI
// ============================================================
function KpiGrid({ summary: s }: { summary: WalletSummary | null }) {
  if (!s) {
    return (
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
        ))}
      </div>
    );
  }
  const services = Object.entries(s.purchases.byService)
    .filter(([, v]) => v > 0)
    .map(([k, v]) => `${SERVICE_LABELS[k] ?? k}: ${formatBC(v)}`)
    .join(" · ");
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Kpi label="إجمالي الأرصدة" value={formatBC(s.totalBalances)} icon={Coins} tone="action" />
      <Kpi label="الرصيد المحجوز" value={formatBC(s.totalHeld)} icon={Lock} tone="slate" />
      <Kpi
        label="شحن مقبول"
        value={formatBC(s.topups.approvedSum)}
        hint={`${s.topups.approvedCount} عملية`}
        icon={CreditCard}
        tone="emerald"
      />
      <Kpi
        label="طلبات شحن مفتوحة"
        value={String(s.topups.pendingCount + s.topups.awaitingSecond)}
        hint={`${s.topups.awaitingSecond} بانتظار موافقة ثانية`}
        icon={CreditCard}
        tone="amber"
        href="/admin/topup-requests"
      />
      <Kpi label="مشتريات الخدمات" value={formatBC(s.purchases.sum)} hint={services || undefined} icon={ShoppingBag} tone="brand" />
      <Kpi
        label="التحويلات"
        value={formatBC(s.transfers.sum)}
        hint={`${s.transfers.count} تحويل`}
        icon={ArrowLeftRight}
        tone="brand"
      />
      <Kpi label="تنبيهات مفتوحة" value={String(s.openAlerts)} icon={AlertTriangle} tone={s.openAlerts > 0 ? "rose" : "slate"} />
      <Kpi
        label="المطابقة"
        value={s.reconcile.mismatches === null ? "—" : `${s.reconcile.mismatches} فرق`}
        hint={s.reconcile.lastRunAt ? `آخر تشغيل ${fmtDate(s.reconcile.lastRunAt)}` : "لم تُشغَّل بعد"}
        icon={RefreshCw}
        tone={s.reconcile.mismatches ? "rose" : "emerald"}
      />
    </div>
  );
}

const TONES = {
  action: "bg-action-50 text-action-700 dark:bg-action-900/30 dark:text-action-300",
  brand: "bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300",
  emerald: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  amber: "bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  rose: "bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  slate: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
};

function Kpi({
  label,
  value,
  hint,
  icon: Icon,
  tone,
  href,
}: {
  label: string;
  value: string;
  hint?: string;
  icon: any;
  tone: keyof typeof TONES;
  href?: string;
}) {
  const body = (
    <div className="h-full rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex items-center gap-2">
        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TONES[tone]}`}>
          <Icon size={15} />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-black text-slate-400">{label}</p>
          <p className="mt-0.5 text-sm font-black tabular-nums text-slate-900 dark:text-white">{value}</p>
        </div>
      </div>
      {hint && <p className="mt-1.5 line-clamp-2 text-[10px] text-slate-500 dark:text-slate-400">{hint}</p>}
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

// ============================================================
// Adjust request row
// ============================================================
function AdjustRequestRow({
  req,
  myUid,
  report,
  onReject,
  onDone,
}: {
  req: AdjustRequestItem;
  myUid: string | null;
  report: (e: unknown) => void;
  onReject: () => void;
  onDone: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const iAmFirst = !!myUid && req.firstApproverId === myUid;

  const approve = async () => {
    setBusy(true);
    try {
      await walletAdjustApprove({ requestId: req.id });
      toast.success("تمت الموافقة الثانية وتنفيذ التعديل");
      onDone();
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-baseline gap-2">
        <p className={`text-base font-black tabular-nums ${req.amount > 0 ? "text-emerald-600" : "text-rose-600"}`} dir="ltr">
          {req.amount > 0 ? "+" : ""}
          {req.amount.toLocaleString("en-US")}
        </p>
        <AwaitingBadge />
      </div>
      <Link href={`/admin/wallet/${req.uid}`} className="font-mono text-[10px] text-brand-700 hover:underline dark:text-brand-300" dir="ltr">
        {req.uid}
      </Link>
      <p className="mt-1 text-[12px] text-slate-700 dark:text-slate-200">«{req.reason}»</p>
      <p className="text-[10px] text-slate-400">{fmtDate(req.createdAtMs)}</p>
      <div className="mt-2 flex gap-2">
        <button
          type="button"
          onClick={onReject}
          disabled={busy}
          className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl border border-rose-300 bg-rose-50 py-2 text-[11px] font-black text-rose-700 disabled:opacity-50 dark:bg-rose-900/20 dark:text-rose-300"
        >
          <XCircle size={13} />
          رفض
        </button>
        {iAmFirst ? (
          <p className="flex-1 self-center text-center text-[10px] text-slate-500">يلزم موافقة موظف آخر</p>
        ) : (
          <button
            type="button"
            onClick={approve}
            disabled={busy}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-xl bg-emerald-600 py-2 text-[11px] font-black text-white disabled:opacity-50"
          >
            <Check size={13} />
            موافقة ثانية
          </button>
        )}
      </div>
    </div>
  );
}

// ============================================================
// Text dialog (close note / reject reason)
// ============================================================
function TextDialog({
  title,
  subtitle,
  label,
  confirmLabel,
  validate,
  onClose,
  onSubmit,
  report,
}: {
  title: string;
  subtitle?: string;
  label: string;
  confirmLabel: string;
  validate: (s: string) => string | null;
  onClose: () => void;
  onSubmit: (text: string) => Promise<string>;
  report: (e: unknown) => void;
}) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    const err = validate(text);
    if (err) {
      toast.warning(err);
      return;
    }
    setBusy(true);
    try {
      toast.success(await onSubmit(text.trim()));
    } catch (e) {
      report(e);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <div className="fixed inset-0 z-40 bg-slate-900/60 backdrop-blur-sm" onClick={busy ? undefined : onClose} />
      <div className="fixed inset-x-4 top-1/2 z-40 mx-auto max-w-md -translate-y-1/2 rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-800 dark:bg-slate-950">
        <div className="mb-3 flex items-start justify-between">
          <div className="min-w-0">
            <h2 className="text-base font-black text-slate-900 dark:text-white">{title}</h2>
            {subtitle && <p className="mt-0.5 truncate text-[12px] text-slate-500 dark:text-slate-400">{subtitle}</p>}
          </div>
          {!busy && (
            <button type="button" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800">
              <X size={14} />
            </button>
          )}
        </div>
        <label className="block text-xs font-black text-slate-700 dark:text-slate-300">{label}</label>
        <textarea
          rows={3}
          maxLength={300}
          value={text}
          onChange={(e) => setText(e.target.value)}
          disabled={busy}
          className="mt-1.5 w-full resize-none rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 dark:border-slate-700 dark:bg-slate-900"
        />
        <p className="text-end text-[10px] text-slate-400">{text.trim().length}/300</p>
        <div className="mt-3 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            className="h-10 rounded-2xl border border-slate-200 px-4 text-xs font-black text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            تراجع
          </button>
          <button
            type="button"
            onClick={submit}
            disabled={busy}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-slate-900 px-4 text-xs font-black text-white disabled:opacity-60 dark:bg-white dark:text-slate-900"
          >
            {busy && <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-current border-t-transparent" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </>
  );
}

// ============================================================
// Users list (opens /admin/wallet/[uid])
// ============================================================
interface UserSummary {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  balance?: number;
}

function UsersList() {
  const [users, setUsers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(() => {
    setLoading(true);
    setFailed(false);
    (async () => {
      try {
        // Latest 200 users by creation (no index on balance; not every user has the field).
        const snap = await getDocs(query(collection(db, "users"), orderBy("createdAt", "desc"), limit(200)));
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as any) })) as UserSummary[];
        setUsers(list.filter((u) => typeof u.balance === "number").sort((a, b) => (b.balance || 0) - (a.balance || 0)));
      } catch (err: any) {
        // eslint-disable-next-line no-console
        console.error("[admin-wallet]", err?.code);
        setFailed(true);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  useEffect(() => load(), [load]);

  const q = search.trim().toLowerCase();
  const filtered = !q
    ? users
    : users.filter(
        (u) =>
          (u.name || "").toLowerCase().includes(q) ||
          (u.email || "").toLowerCase().includes(q) ||
          (u.phone || "").toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
      );

  return (
    <Section title="محافظ المستخدمين">
      <div className="relative mb-2">
        <Search size={15} className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="بحث بالاسم، البريد، الهاتف، المعرّف..."
          className="h-10 w-full rounded-2xl border border-slate-200 bg-white pe-10 ps-3 text-sm outline-none focus:border-action-400 dark:border-slate-700 dark:bg-slate-900"
        />
      </div>
      {loading ? (
        <Skeleton />
      ) : failed ? (
        <LoadError text="تعذّر تحميل المحافظ" onRetry={load} />
      ) : filtered.length === 0 ? (
        <Empty text={search ? "لا نتائج للبحث" : "لا يوجد مستخدمون برصيد بعد"} />
      ) : (
        <div className="space-y-2">
          {filtered.map((u) => (
            <Link
              key={u.id}
              href={`/admin/wallet/${u.id}`}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 transition hover:border-action-300 dark:border-slate-800 dark:bg-slate-900"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500 to-blue-600 text-sm font-black text-white">
                {(u.name || u.email || "?").charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-black text-slate-900 dark:text-white">{u.name || u.email || u.id}</p>
                {u.email && (
                  <p className="truncate text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
                    {u.email}
                  </p>
                )}
              </div>
              <p className="text-base font-black tabular-nums text-action-600 dark:text-action-400">{formatBC(u.balance || 0)}</p>
            </Link>
          ))}
        </div>
      )}
    </Section>
  );
}

// ============================================================
// Small pieces
// ============================================================
function Section({ title, count, children }: { title: string; count?: number; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-2 text-xs font-black text-slate-500 dark:text-slate-400">
        {title}
        {typeof count === "number" && count > 0 && (
          <span className="ms-1.5 rounded-full bg-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700 dark:bg-slate-800 dark:text-slate-200">
            {count}
          </span>
        )}
      </h2>
      {children}
    </section>
  );
}

function MetaLine({ meta }: { meta: AlertItem["meta"] }) {
  const entries = Object.entries(meta).filter(([k]) => k !== "firstApproverId" && k !== "requestId");
  if (entries.length === 0) return null;
  return (
    <p className="mt-0.5 text-[10px] text-slate-500 dark:text-slate-400" dir="ltr">
      {entries.map(([k, v]) => `${k}: ${v}`).join(" · ")}
    </p>
  );
}

function LoadError({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 dark:border-rose-900/40 dark:bg-rose-900/20">
      <p className="text-xs font-black text-rose-700 dark:text-rose-300">{text}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex shrink-0 items-center gap-1 rounded-xl bg-white px-3 py-1.5 text-[11px] font-black text-rose-700 shadow-sm hover:bg-rose-100 dark:bg-slate-900 dark:text-rose-300"
      >
        <RefreshCw size={12} />
        إعادة المحاولة
      </button>
    </div>
  );
}

/** walletAdminList returned a nextCursor: the page shows the newest 50 only. */
function MoreNote() {
  return (
    <p className="rounded-xl bg-amber-50 p-2 text-center text-[11px] font-bold text-amber-700 dark:bg-amber-900/20 dark:text-amber-300">
      يوجد المزيد — أغلق بعض العناصر لعرض الباقي
    </p>
  );
}

function Skeleton() {
  return (
    <div className="space-y-2">
      {[...Array(2)].map((_, i) => (
        <div key={i} className="h-16 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900" />
      ))}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs font-black text-slate-500 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400">
      {text}
    </div>
  );
}
