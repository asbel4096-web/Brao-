"use client";

/**
 * F08 — one part request. The buyer compares offers (cheapest first) and stops / accepts / completes /
 * cancels; a seller sends, edits or withdraws one offer. Every change goes through the server.
 */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ImagePlus, MessageCircle, X } from "lucide-react";
import { Photo } from "@/components/listing-images/photo";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { validateImageFile } from "@/lib/dealer/storage";
import {
  acceptsOffers, carLine, offerValid, OFFER_STATUSES, PART_CONDITIONS, PART_REQUEST_LIMITS, PART_REQUEST_STATUSES,
  STATUS_TONE, type PartOffer, type PartRequest,
} from "@/lib/part-requests/core";
import {
  actOnPartRequest, openDirectChat, partRequestError, submitPartOffer, watchMyOffer, watchOffers, watchRequest,
  withdrawPartOffer, type OfferForm,
} from "@/lib/part-requests/client";
import { formatPrice } from "@/lib/utils";

const field = "h-11 w-full rounded-xl border border-slate-200 px-3 text-sm dark:border-slate-700 dark:bg-slate-950";
const dateText = (ms: number | null) => (ms ? new Date(ms).toLocaleDateString("ar-LY") : "");

export default function PartRequestPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth() as any;
  const [r, setR] = useState<PartRequest | null | undefined>(undefined);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!user || !id) return;
    return watchRequest(id, setR, () => setError(true));
  }, [user, id]);

  if (!user) {
    return (
      <section className="container max-w-2xl py-10 text-center" dir="rtl">
        <p className="text-sm text-slate-600 dark:text-slate-300">سجّل الدخول لعرض الطلب.</p>
        <Link href={`/login?redirect=/part-requests/${id}`} className="btn-primary mt-4 inline-flex h-11 items-center px-5 text-sm">
          تسجيل الدخول
        </Link>
      </section>
    );
  }
  if (error) return <p className="container py-10 text-center text-sm text-rose-600" dir="rtl">تعذّر تحميل الطلب.</p>;
  if (r === undefined) return <div className="container max-w-2xl py-8"><div className="skeleton h-40 w-full rounded-3xl" /></div>;
  if (r === null) return <p className="container py-10 text-center text-sm text-slate-500" dir="rtl">الطلب غير موجود.</p>;

  const mine = r.buyerId === user.uid;
  return (
    <section className="container max-w-2xl py-6 sm:py-8" dir="rtl">
      <Link href="/part-requests" className="text-sm font-bold text-blue-600">← اطلب قطعة</Link>
      <Header r={r} />
      {mine ? <BuyerPanel r={r} me={user.uid} /> : <SellerPanel r={r} me={user.uid} />}
    </section>
  );
}

function Header({ r }: { r: PartRequest }) {
  const rows: [string, string][] = [
    ["السيارة", carLine(r)],
    ["المحرك", r.engine],
    ["رقم الهيكل", r.vin],
    ["المدينة", r.city],
    ["الحالة المطلوبة", PART_CONDITIONS[r.condition] ?? r.condition],
    ["ينتهي", dateText(r.expiresAt)],
  ];
  return (
    <div className="mt-3 rounded-3xl border border-slate-200 p-5 dark:border-slate-800">
      <div className="flex items-start justify-between gap-3">
        <h1 className="text-xl font-black text-slate-900 dark:text-white">{r.partName}</h1>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS_TONE[r.status] ?? ""}`}>
          {PART_REQUEST_STATUSES[r.status] ?? r.status}
        </span>
      </div>
      {r.imageUrl && <Photo src={r.imageUrl} size="400px" alt={r.partName} className="mt-3 h-auto max-h-64 w-auto max-w-full rounded-2xl object-cover" />}
      <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
        {rows.filter(([, v]) => v).map(([k, v]) => (
          <div key={k}>
            <dt className="text-xs text-slate-500">{k}</dt>
            <dd className="font-bold text-slate-800 dark:text-slate-200" dir={k === "رقم الهيكل" ? "ltr" : undefined}>{v}</dd>
          </div>
        ))}
      </dl>
      {r.description && <p className="mt-3 whitespace-pre-line text-sm text-slate-700 dark:text-slate-300">{r.description}</p>}
      <p className="mt-3 text-xs text-slate-500">يُعرض التوافق كما يصرّح به البائع؛ تأكّد من مطابقة القطعة قبل الشراء.</p>
    </div>
  );
}

function useChat(me: string) {
  const router = useRouter();
  const toast = useToast();
  return async (other: string) => {
    try {
      router.push(`/messages/${await openDirectChat(me, other)}`);
    } catch {
      toast.error("تعذّر فتح المحادثة");
    }
  };
}

function BuyerPanel({ r, me }: { r: PartRequest; me: string }) {
  const toast = useToast();
  const chat = useChat(me);
  const [offers, setOffers] = useState<PartOffer[] | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => watchOffers(r.id, setOffers, () => setOffers([])), [r.id]);

  const act = async (action: string, offerId?: string, confirmText?: string) => {
    if (confirmText && !window.confirm(confirmText)) return;
    setBusy(true);
    try {
      await actOnPartRequest(r.id, action, offerId);
    } catch (e) {
      toast.error(partRequestError(e));
    } finally {
      setBusy(false);
    }
  };

  const now = Date.now();
  const canAccept = ["receiving_offers", "under_review"].includes(r.status) && (r.expiresAt == null || r.expiresAt > now);
  return (
    <div className="mt-5">
      <div className="flex flex-wrap gap-2">
        {["open", "receiving_offers"].includes(r.status) && (
          <button type="button" disabled={busy} onClick={() => act("review")} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700">
            إيقاف استقبال العروض
          </button>
        )}
        {r.status === "under_review" && (
          <button type="button" disabled={busy} onClick={() => act("reopen")} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700">
            استقبال العروض مجدداً
          </button>
        )}
        {r.status === "accepted" && (
          <button type="button" disabled={busy} onClick={() => act("complete", undefined, "هل استلمت القطعة وأُتمّ البيع؟")} className="btn-primary h-10 px-4 text-sm">
            تم الشراء
          </button>
        )}
        {(["open", "receiving_offers", "under_review", "accepted"].includes(r.status)) && (
          <button type="button" disabled={busy} onClick={() => act("cancel", undefined, "إلغاء الطلب؟ لن يستقبل عروضاً بعد ذلك.")}
            className="rounded-full border border-rose-200 px-4 py-2 text-sm font-bold text-rose-600 dark:border-rose-500/30">
            إلغاء الطلب
          </button>
        )}
      </div>

      <h2 className="mt-6 text-lg font-black text-slate-900 dark:text-white">العروض ({offers?.length ?? r.offersCount})</h2>
      {offers === null ? (
        <div className="skeleton mt-3 h-24 w-full rounded-3xl" />
      ) : offers.length === 0 ? (
        <p className="mt-2 text-sm text-slate-500">لم تصل عروض بعد. سنُعلمك عند وصول أول عرض.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {offers.map((o) => {
            const valid = offerValid(o, now);
            return (
              <li key={o.sellerId} className={`rounded-3xl border p-4 ${o.status === "accepted" ? "border-emerald-400" : "border-slate-200 dark:border-slate-800"}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="font-black text-slate-900 dark:text-white">{o.sellerName}</span>
                  {o.status === "accepted" && <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-bold text-emerald-700">مقبول</span>}
                </div>
                <p className="mt-1 text-lg font-black text-blue-700 dark:text-blue-300">{formatPrice(o.price)}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {[
                    PART_CONDITIONS[o.condition] ?? o.condition,
                    o.city,
                    o.deliveryDays != null ? (o.deliveryDays === 0 ? "توصيل اليوم" : `توصيل خلال ${o.deliveryDays} يوم`) : "",
                    valid || o.status === "accepted" ? `صالح حتى ${dateText(o.validUntil)}` : "انتهت صلاحية العرض",
                  ].filter(Boolean).join(" · ")}
                </p>
                {o.note && <p className="mt-2 text-sm text-slate-700 dark:text-slate-300">{o.note}</p>}
                {o.images.length > 0 && (
                  <div className="mt-2 flex gap-2 overflow-x-auto">
                    {o.images.map((u) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer"><Photo src={u} size={80} alt="" className="h-20 w-20 rounded-xl object-cover" /></a>
                    ))}
                  </div>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" onClick={() => chat(o.sellerId)} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700">
                    <MessageCircle className="h-4 w-4" /> مراسلة التاجر
                  </button>
                  {canAccept && valid && (
                    <button type="button" disabled={busy} onClick={() => act("accept", o.sellerId, `قبول عرض ${o.sellerName} بسعر ${formatPrice(o.price)}؟`)}
                      className="btn-primary h-10 px-4 text-sm">
                      قبول العرض
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function SellerPanel({ r, me }: { r: PartRequest; me: string }) {
  const toast = useToast();
  const chat = useChat(me);
  const [mine, setMine] = useState<PartOffer | null | undefined>(undefined);
  const [editing, setEditing] = useState(false);
  useEffect(() => watchMyOffer(r.id, me, setMine), [r.id, me]);

  if (mine === undefined) return <div className="skeleton mt-5 h-24 w-full rounded-3xl" />;
  const open = acceptsOffers(r, Date.now());
  const active = mine && mine.status !== "withdrawn";

  const withdraw = async () => {
    if (!window.confirm("سحب عرضك؟")) return;
    try {
      await withdrawPartOffer(r.id);
    } catch (e) {
      toast.error(partRequestError(e));
    }
  };

  return (
    <div className="mt-5">
      {active && !editing ? (
        <div className="rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
          <div className="flex items-center justify-between">
            <h2 className="font-black text-slate-900 dark:text-white">عرضك</h2>
            <span className="text-xs font-bold text-slate-500">{OFFER_STATUSES[mine!.status] ?? mine!.status}</span>
          </div>
          <p className="mt-1 text-lg font-black text-blue-700 dark:text-blue-300">{formatPrice(mine!.price)}</p>
          <p className="text-xs text-slate-500">صالح حتى {dateText(mine!.validUntil)}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {mine!.status === "accepted" && (
              <button type="button" onClick={() => chat(r.buyerId)} className="btn-primary inline-flex h-10 items-center gap-1 px-4 text-sm">
                <MessageCircle className="h-4 w-4" /> مراسلة المشتري
              </button>
            )}
            {mine!.status === "active" && open && (
              <button type="button" onClick={() => setEditing(true)} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold dark:border-slate-700">
                تعديل العرض
              </button>
            )}
            {mine!.status === "active" && (
              <button type="button" onClick={withdraw} className="rounded-full border border-rose-200 px-4 py-2 text-sm font-bold text-rose-600 dark:border-rose-500/30">
                سحب العرض
              </button>
            )}
          </div>
        </div>
      ) : open ? (
        <OfferFormBox r={r} me={me} initial={active ? mine! : null} onDone={() => setEditing(false)} />
      ) : (
        <p className="text-sm text-slate-500">هذا الطلب لا يستقبل عروضاً الآن.</p>
      )}
    </div>
  );
}

function OfferFormBox({ r, me, initial, onDone }: { r: PartRequest; me: string; initial: PartOffer | null; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState<OfferForm>({
    price: initial ? String(initial.price) : "",
    condition: initial?.condition || (r.condition === "used" ? "used" : "new"),
    city: initial?.city || "",
    validDays: "7",
    deliveryDays: initial?.deliveryDays != null ? String(initial.deliveryDays) : "",
    note: initial?.note || "",
  });
  const [keep, setKeep] = useState<string[]>(initial?.images ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const set = (k: keyof OfferForm) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }));
  const [vMin, vMax] = PART_REQUEST_LIMITS.offerValidDays;
  const [dMin, dMax] = PART_REQUEST_LIMITS.deliveryDays;

  const add = async (file: File | undefined) => {
    if (!file) return;
    const v = await validateImageFile(file, { kind: "parts", maxMB: 10 });
    if (!v.ok) return toast.error(v.error || "صورة غير صالحة");
    setFiles((x) => [...x, file]);
  };

  const submit = async () => {
    const price = Number(f.price);
    const valid = Number(f.validDays);
    const del = f.deliveryDays.trim() ? Number(f.deliveryDays) : null;
    const e =
      !(price > 0) ? "أدخل سعراً صحيحاً"
      : f.city.trim().length < 2 ? "اكتب مدينتك"
      : !Number.isInteger(valid) || valid < vMin || valid > vMax ? `صلاحية العرض من ${vMin} إلى ${vMax} يوماً`
      : del != null && (!Number.isInteger(del) || del < dMin || del > dMax) ? `مدة التوصيل من ${dMin} إلى ${dMax} يوماً`
      : null;
    setErr(e);
    if (e) return;
    setBusy(true);
    try {
      await submitPartOffer(me, r.id, f, keep, files);
      toast.success(initial ? "عُدّل عرضك." : "أُرسل عرضك إلى المشتري.");
      onDone();
    } catch (x) {
      setErr(partRequestError(x));
    } finally {
      setBusy(false);
    }
  };

  const count = keep.length + files.length;
  return (
    <div className="space-y-3 rounded-3xl border border-slate-200 p-4 dark:border-slate-800">
      <h2 className="font-black text-slate-900 dark:text-white">{initial ? "تعديل عرضك" : "قدّم عرض سعر"}</h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="block text-sm font-bold">
          السعر (د.ل) *
          <input value={f.price} onChange={set("price")} inputMode="decimal" className={`${field} mt-1`} />
        </label>
        <label className="block text-sm font-bold">
          مدينتك *
          <input value={f.city} onChange={set("city")} maxLength={60} className={`${field} mt-1`} />
        </label>
        <label className="block text-sm font-bold">
          صالح لمدة (يوم) *
          <input value={f.validDays} onChange={set("validDays")} inputMode="numeric" className={`${field} mt-1`} />
        </label>
        <label className="block text-sm font-bold">
          التوصيل خلال (يوم)
          <input value={f.deliveryDays} onChange={set("deliveryDays")} inputMode="numeric" className={`${field} mt-1`} placeholder="اختياري" />
        </label>
      </div>
      <div className="flex gap-2">
        {["new", "used"].map((k) => (
          <button key={k} type="button" onClick={() => setF((x) => ({ ...x, condition: k }))}
            className={`rounded-full border px-4 py-2 text-sm font-bold ${f.condition === k ? "border-blue-600 bg-blue-600 text-white" : "border-slate-200 dark:border-slate-700"}`}>
            {PART_CONDITIONS[k]}
          </button>
        ))}
      </div>
      <textarea value={f.note} onChange={set("note")} maxLength={500} rows={2} placeholder="ملاحظة (اختياري)"
        className="w-full rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700 dark:bg-slate-950" />
      <div className="flex flex-wrap gap-2">
        {keep.map((u) => (
          <span key={u} className="relative">
            <Photo src={u} size={80} alt="" className="h-16 w-16 rounded-xl object-cover" />
            <button type="button" aria-label="إزالة" onClick={() => setKeep((x) => x.filter((y) => y !== u))} className="absolute -left-1 -top-1 rounded-full bg-slate-900 p-0.5 text-white"><X className="h-3 w-3" /></button>
          </span>
        ))}
        {files.map((file, i) => (
          <span key={i} className="relative">
            <img src={URL.createObjectURL(file)} alt="" className="h-16 w-16 rounded-xl object-cover" />
            <button type="button" aria-label="إزالة" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} className="absolute -left-1 -top-1 rounded-full bg-slate-900 p-0.5 text-white"><X className="h-3 w-3" /></button>
          </span>
        ))}
        {count < PART_REQUEST_LIMITS.maxOfferImages && (
          <label className="flex h-16 w-16 cursor-pointer items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-slate-700" aria-label="أضف صورة">
            <ImagePlus className="h-5 w-5 text-slate-500" />
            <input type="file" accept="image/*" className="hidden" onChange={(e) => add(e.target.files?.[0])} />
          </label>
        )}
      </div>
      {err && <p className="text-sm font-bold text-rose-600">{err}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={submit} disabled={busy} className="btn-primary h-11 flex-1 text-sm">
          {busy ? "جارٍ الإرسال..." : initial ? "حفظ التعديل" : "أرسل العرض"}
        </button>
        {initial && (
          <button type="button" onClick={onDone} className="rounded-xl border border-slate-200 px-4 text-sm font-bold dark:border-slate-700">إلغاء</button>
        )}
      </div>
    </div>
  );
}
