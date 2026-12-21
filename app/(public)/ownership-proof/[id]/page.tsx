"use client";

/**
 * F10 — «إثبات ملكية السيارة» (stage 2) for one of the seller's listings. Staff review before the
 * listing shows «ملكية موثّقة»; the mark goes away if the car data in the listing changes.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { LIMITS, canSubmit, ownershipFolder } from "@/lib/seller-verification/core";
import { submitOwnership, verificationError, watchDoc, type Row } from "@/lib/seller-verification/client";
import { DocsPicker, History, StatusChip } from "@/components/seller-verification/parts";

const input = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950";

export default function OwnershipProofPage() {
  const { id } = useParams<{ id: string }>();
  const { user, loading } = useAuth() as any;
  const toast = useToast();
  const [proof, setProof] = useState<Row | null | undefined>(undefined);
  const [kind, setKind] = useState<"ownership" | "possession">("ownership");
  const [vin, setVin] = useState("");
  const [note, setNote] = useState("");
  const [docs, setDocs] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => (user && id ? watchDoc(`ownershipProofs/${id}`, setProof) : undefined), [user, id]);

  if (loading || (user && proof === undefined)) return <div className="container max-w-2xl py-8"><div className="skeleton h-40 w-full rounded-3xl" /></div>;
  if (!user) return <p className="container py-10 text-center text-sm" dir="rtl"><Link className="font-bold text-blue-600" href={`/login?redirect=/ownership-proof/${id}`}>سجّل الدخول</Link></p>;
  const status = proof?.status ?? "unverified";

  const submit = async () => {
    if (!docs.length) return toast.error("أرفق مستند الملكية أو الحيازة");
    setBusy(true);
    try {
      await submitOwnership({ listingId: id, kind, vin: vin.trim(), note: note.trim(), docs });
      toast.success("أُرسل إثبات الملكية للمراجعة.");
      setDocs([]);
    } catch (e) {
      toast.error(verificationError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="container max-w-2xl space-y-4 py-6 sm:py-8" dir="rtl">
      <Link href={`/listings/${id}`} className="text-sm font-bold text-blue-600">← الإعلان</Link>
      <h1 className="text-2xl font-black text-slate-900 dark:text-white">إثبات ملكية السيارة</h1>
      <div className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
        <div className="flex items-center justify-between"><h2 className="font-black">علامة «ملكية موثّقة»</h2><StatusChip status={status} /></div>
        <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">
          {status === "verified"
            ? "تظهر العلامة على إعلانك. تزول تلقائياً إذا غيّرت بيانات السيارة."
            : proof?.decisionReason || "أرفق مستنداً يثبت ملكيتك أو حيازتك للسيارة؛ يراجعه فريق Bratsho قبل ظهور العلامة."}
        </p>
      </div>
      {canSubmit(status) && (
        <div className="space-y-3">
          <div className="inline-flex rounded-xl border border-slate-200 p-1 dark:border-slate-700" role="radiogroup">
            {([["ownership", "مالك السيارة"], ["possession", "حائز (تفويض/وكالة)"]] as const).map(([k, l]) => (
              <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => setKind(k)}
                className={`rounded-lg px-3 py-1.5 text-sm font-bold ${kind === k ? "bg-blue-600 text-white" : ""}`}>{l}</button>
            ))}
          </div>
          <input value={vin} onChange={(e) => setVin(e.target.value.toUpperCase())} maxLength={17} placeholder="رقم الهيكل VIN (إن لم يكن في الإعلان)" className={input} dir="ltr" />
          <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={LIMITS.noteMax} placeholder="ملاحظة (اختياري)" className={input} />
          <DocsPicker folder={ownershipFolder(user.uid, id)} paths={docs} onChange={setDocs}
            hint={kind === "ownership" ? "صورة كتيّب السيارة (الملكية) يظهر فيها رقم الهيكل." : "صورة التفويض أو الوكالة مع صورة الملكية."} />
          <button type="button" disabled={busy} onClick={submit} className="btn-primary h-12 w-full text-sm">{busy ? "جارٍ الإرسال..." : "إرسال للمراجعة"}</button>
        </div>
      )}
      <History path={`ownershipProofs/${id}`} />
    </section>
  );
}
