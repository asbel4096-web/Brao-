"use client";

/** The proofs of business in one state, for reviewers: read the photos, then accept or refuse. The server checks the role again. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { FileCheck2, FileX, ImageIcon } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { businessDocUrl, errorMessage, reviewBusiness, watchBusinessQueue } from "@/lib/real-estate/client";
import { agentPath, BUSINESS_ACTIONS, BUSINESS_LIMITS, BUSINESS_STATUSES, type PropertyBusiness } from "@/lib/real-estate/core";
import { timeAgo } from "@/lib/utils";
import { BusinessRows } from "./business";
import { Chips, Loading, Message, Retry } from "./ui";

const DECISIONS: Record<string, { label: string; done: string; danger?: boolean }> = {
  approve: { label: "قبول المستندات", done: "قُبلت المستندات وأُبلغ المعلن" },
  reject: { label: "رفض", done: "رُفضت المستندات وأُبلغ المعلن", danger: true },
  suspend: { label: "إيقاف التوثيق", done: "أُوقف التوثيق وأُبلغ المعلن", danger: true },
  reinstate: { label: "إعادة التوثيق", done: "عاد التوثيق وأُبلغ المعلن" },
};

export function BusinessQueue() {
  const [status, setStatus] = useState("pending");
  const [list, setList] = useState<PropertyBusiness[] | "failed" | null>(null);
  const [run, setRun] = useState(0);
  useEffect(() => {
    setList(null);
    return watchBusinessQueue(status, setList, () => setList("failed"));
  }, [status, run]);
  return (
    <div className="space-y-5">
      <Chips options={BUSINESS_STATUSES} value={status} onChange={(v) => v && setStatus(v)} />
      {list === null ? <Loading />
        : list === "failed" ? <Message icon={FileX} text="تعذّر تحميل المستندات. تحقّق من اتصالك." action={<Retry onClick={() => setRun(run + 1)} />} />
          : !list.length ? <Message icon={FileCheck2} text={status === "pending" ? "لا توجد مستندات تنتظر المراجعة" : "لا توجد مستندات هنا"} />
            : <div className="grid gap-4 lg:grid-cols-2">{list.map((b) => <Proof key={b.uid} proof={b} />)}</div>}
    </div>
  );
}

function Proof({ proof: b }: { proof: PropertyBusiness }) {
  const { user } = useAuth();
  const { role, can, isSuperAdmin } = useAdminRole();
  const toast = useToast(), confirm = useConfirm();
  const [asking, setAsking] = useState<string | null>(null);
  const [reason, setReason] = useState("");
  const [photo, setPhoto] = useState<{ url: string; title: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const serious = isSuperAdmin || role === "admin";
  const actions = can("listings.approve") && (user?.uid !== b.uid || isSuperAdmin)
    ? Object.keys(DECISIONS).filter((a) => BUSINESS_ACTIONS[a].from.includes(b.status) && (serious || a === "approve" || a === "reject")) : [];

  const work = async (what: () => Promise<unknown>) => {
    setBusy(true);
    try {
      await what();
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const send = (action: string, why = "") => work(async () => {
    await reviewBusiness(b, action, why);
    toast.success(DECISIONS[action].done);
    setAsking(null);
  });
  const decide = async (action: string) => {
    if (DECISIONS[action].danger) return setReason(""), setAsking(action);
    const ok = await confirm({
      title: `${DECISIONS[action].label}؟`, message: `يستطيع «${b.name}» نشر إعلاناته العقارية بعد مراجعتها.`, confirmLabel: "نعم",
    });
    if (ok) await send(action);
  };
  const short = reason.trim().length < BUSINESS_LIMITS.reasonMin;

  return (
    <article className="card space-y-3 p-4">
      {b.submittedAt !== null && <p className="text-xs text-slate-500 dark:text-slate-400">{timeAgo(b.submittedAt)}</p>}
      <BusinessRows proof={b} />
      {b.reason && <p className="whitespace-pre-line text-sm text-slate-600 dark:text-slate-300">السبب: {b.reason}</p>}
      <div className="flex flex-wrap gap-2">
        {([["registryDoc", "صورة السجل التجاري"], ["licenseDoc", "صورة الترخيص"]] as const).map(([doc, title]) => b[doc] && (
          <button key={doc} type="button" className="btn-secondary px-4 py-2.5" disabled={busy}
            onClick={() => work(async () => setPhoto({ url: await businessDocUrl(b.uid, doc), title }))}>
            <ImageIcon size={16} /> {title}
          </button>
        ))}
        <Link href={agentPath(b.uid)} className="btn-ghost">صفحة المعلن</Link>
      </div>
      {actions.length > 0 && (
        <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3 dark:border-slate-800">
          {actions.map((a) => (
            <button key={a} type="button" disabled={busy} onClick={() => decide(a)}
              className={`${DECISIONS[a].danger ? "btn-secondary text-rose-600 dark:text-rose-400" : "btn-success"} px-4 py-2.5`}>
              {DECISIONS[a].label}
            </button>
          ))}
        </div>
      )}
      <div className="contents">{/* the spacing of the card must not move the sheets */}
      <Sheet open={asking !== null} title={asking ? DECISIONS[asking].label : ""} onClose={() => setAsking(null)} busy={busy}>
        <div className="space-y-4">
          <label className="block">
            <span className="label">السبب، ويصل إلى المعلن</span>
            <textarea className="input" rows={4} maxLength={BUSINESS_LIMITS.reasonMax} value={reason} onChange={(e) => setReason(e.target.value)} />
          </label>
          <button type="button" className="btn-primary w-full" disabled={short || busy} onClick={() => asking && send(asking, reason.trim())}>
            {short ? `اكتب ${BUSINESS_LIMITS.reasonMin} أحرف على الأقل` : "إرسال القرار"}
          </button>
        </div>
      </Sheet>
      <Sheet open={photo !== null} title={photo?.title ?? ""} onClose={() => setPhoto(null)}>
        {/* The link stops working after 10 minutes, so it goes past the image optimizer and its cache. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {photo && <img src={photo.url} alt={photo.title} referrerPolicy="no-referrer" className="mx-auto max-h-[75vh] w-auto rounded-2xl" />}
      </Sheet>
      </div>
    </article>
  );
}
