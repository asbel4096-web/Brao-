"use client";

/**
 * F10 — staff queue: account verification and car ownership proofs. Reviewers (super_admin, admin,
 * moderator) start reviews, approve and reject; only admins suspend or reinstate. Documents open
 * through a 10-minute link that the server logs under the reviewer's name.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { FileLock2 } from "lucide-react";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { ACTION_LABELS, LIMITS, STATUS_LABELS, TYPE_LABELS, needsReason, staffActionsFor, type VStatus, type VType } from "@/lib/seller-verification/core";
import { docUrl, reviewApplication, reviewOwnership, verificationError, watchQueue, type Row } from "@/lib/seller-verification/client";
import { StatusChip } from "@/components/seller-verification/parts";

const date = (t: any) => (t?.toDate ? t.toDate().toLocaleDateString("ar-LY") : "");

function Queue() {
  const { role } = useAdminRole();
  const [ownership, setOwnership] = useState(false);
  const [status, setStatus] = useState<VStatus>("pending");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    setRows(null);
    setError(false);
    return watchQueue(ownership, status, setRows, () => setError(true));
  }, [ownership, status]);
  const statuses: VStatus[] = ["pending", "under_review", "verified", "rejected", ownership ? "unverified" : "suspended"];

  return (
    <div className="space-y-4" dir="rtl">
      <h1 className="text-2xl font-black">مراجعة التوثيق</h1>
      <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700">
        {([[false, "توثيق الحسابات"], [true, "ملكية السيارات"]] as const).map(([v, l]) => (
          <button key={l} type="button" onClick={() => { setOwnership(v); setStatus("pending"); }}
            className={`rounded-lg px-3 py-1.5 text-sm font-bold ${ownership === v ? "bg-blue-600 text-white" : ""}`}>{l}</button>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {statuses.map((s) => (
          <button key={s} type="button" onClick={() => setStatus(s)}
            className={`rounded-full border px-3 py-1 text-sm font-bold ${status === s ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>{STATUS_LABELS[s]}</button>
        ))}
      </div>
      {error && <p className="text-sm text-rose-600">تعذّر التحميل.</p>}
      {!rows ? !error && <div className="skeleton h-28 w-full rounded-3xl" /> : rows.length === 0 ? (
        <p className="text-sm text-slate-500">لا طلبات في هذه الحالة.</p>
      ) : (
        <ul className="space-y-3">{rows.map((r) => <Card key={r.id} row={r} ownership={ownership} role={role} />)}</ul>
      )}
    </div>
  );
}

function Card({ row, ownership, role }: { row: Row; ownership: boolean; role: string | null }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const actions = staffActionsFor(row.status, role, ownership);
  const v = row.vehicle ?? {};
  const fields: [string, string][] = ownership
    ? [["السيارة", [v.brand, v.model, v.year].filter(Boolean).join(" ")], ["رقم الهيكل", row.vin ?? ""], ["الصفة", row.kind === "possession" ? "حائز" : "مالك"], ["ملاحظة", row.note ?? ""], ["أُرسل", date(row.submittedAt)]]
    : [["النوع", TYPE_LABELS[row.type as VType] ?? row.type], ["السجل التجاري", row.registryNumber ?? ""], ["الرقم الضريبي", row.taxNumber ?? ""], ["الهاتف", row.phone ?? ""], ["المدينة", row.city ?? ""], ["ملاحظة", row.note ?? ""], ["المحاولة", String(row.attempts ?? "")], ["أُرسل", date(row.submittedAt)]];

  const open = async (i: number) => {
    try {
      window.open(await docUrl(ownership ? { listingId: row.id } : { uid: row.id }, i), "_blank", "noopener");
    } catch (e) {
      toast.error(verificationError(e));
    }
  };
  const act = async (a: string) => {
    let reason = "";
    if (needsReason(a)) {
      reason = (window.prompt(`${ACTION_LABELS[a]} — السبب (يُرسل لصاحب الطلب):`) ?? "").trim();
      if (reason.length < LIMITS.reasonMin) return toast.error("اكتب سبباً واضحاً");
    } else if (!window.confirm(`${ACTION_LABELS[a]}؟`)) return;
    setBusy(true);
    try {
      await (ownership ? reviewOwnership(row.id, a, reason) : reviewApplication(row.id, a, reason));
      toast.success(`تم: ${ACTION_LABELS[a]}`);
    } catch (e) {
      toast.error(verificationError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
      <div className="flex items-center justify-between gap-2">
        <span className="font-black">{ownership ? row.listingTitle || "إعلان" : row.businessName}</span>
        <StatusChip status={row.status} />
      </div>
      <dl className="mt-2 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2">
        {fields.filter(([, x]) => x).map(([k, x]) => <div key={k} className="flex gap-2"><dt className="w-24 shrink-0 text-slate-500">{k}</dt><dd>{x}</dd></div>)}
      </dl>
      {row.decisionReason && <p className="mt-1 text-xs text-slate-500">آخر قرار: {row.decisionReason}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {(row.docs ?? []).map((_: string, i: number) => (
          <button key={i} type="button" onClick={() => open(i)} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-sm dark:border-slate-700">
            <FileLock2 className="h-4 w-4" /> مستند {i + 1}
          </button>
        ))}
        <Link href={ownership ? `/listings/${row.id}` : `/admin/users/${row.id}`} className="rounded-full px-3 py-1 text-sm font-bold text-blue-600">
          {ownership ? "فتح الإعلان" : "فتح الحساب"}
        </Link>
      </div>
      <p className="mt-1 text-xs text-slate-500">فتح أي مستند يُسجَّل باسمك في سجل الإدارة.</p>
      {actions.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {actions.map((a) => (
            <button key={a} type="button" disabled={busy} onClick={() => act(a)}
              className={needsReason(a) ? "rounded-xl border border-rose-300 px-4 py-2 text-sm font-bold text-rose-700" : "btn-primary px-4 py-2 text-sm"}>
              {ACTION_LABELS[a]}
            </button>
          ))}
        </div>
      )}
    </li>
  );
}

export default function SellerVerificationAdminPage() {
  return (
    <AdminPermissionGate permission="verification.review" label="مراجعة التوثيق">
      <Queue />
    </AdminPermissionGate>
  );
}
