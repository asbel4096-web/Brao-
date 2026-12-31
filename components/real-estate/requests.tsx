"use client";

/** «طلبات العقارات»: people write what they look for, and offices and companies with accepted documents answer. */
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { CheckCircle2, ClipboardList, FileX, Loader2, Send } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useAdvertiser, useFeed, useList, useMyBusiness, useWatch } from "@/hooks/real-estate/use-real-estate";
import { errorMessage, fetchMine, PropertyCallError, readProperty } from "@/lib/real-estate/client";
import { isPropertyVisible, LIMITS, PROPERTY_TYPES, RENT_PERIODS, requestPath, type Doc, type Property } from "@/lib/real-estate/core";
import { errorText } from "@/lib/real-estate/form";
import { parseQuery } from "@/lib/real-estate/query";
import {
  isRequestOpen, replyProblem, REQUEST_LIMITS, REQUEST_PURPOSES, requestStatusLabel, REQUESTS_PATH, requestTakesRooms, setRequestField, validateRequest,
  type PropertyRequest, type RequestReply,
} from "@/lib/real-estate/requests";
import { closeRequest, createRequest, fetchOpenRequests, replyToRequest, watchMyRequests, watchReplies, watchRequest } from "@/lib/real-estate/requests-client";
import { cn, formatPrice, timeAgo } from "@/lib/utils";
import { AdvertiserTile, ChatButton } from "./contact";
import { CitySelect, Field, Group, numberOf } from "./fields";
import { CURRENCY } from "./filters";
import { PropertyCard } from "./property-card";
import { Block, Facts } from "./property-details";
import { Chip, Chips, ListGrid, Loading, Message, Retry, SectionHead, TYPE_ICONS } from "./ui";

const FAILED = "تعذّر تحميل الطلبات. تحقّق من اتصالك.";
const NEW = `${REQUESTS_PATH}/new`;
const askButton = <Link href={NEW} className="btn-action">اطلب عقاراً</Link>;

const titleOf = (r: PropertyRequest) =>
  [REQUEST_PURPOSES[r.purpose], PROPERTY_TYPES[r.propertyType], r.rentPeriod && RENT_PERIODS[r.rentPeriod]].filter(Boolean).join("، ");

function RequestCard({ request: r }: { request: PropertyRequest }) {
  const Icon = TYPE_ICONS[r.propertyType] ?? ClipboardList;
  const open = isRequestOpen(r, Date.now());
  return (
    <Link href={requestPath(r.id)} className="card flex flex-col gap-3 p-4 transition hover:border-brand-300">
      <span className="flex items-start gap-3">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-300"><Icon size={21} /></span>
        <span className="min-w-0 flex-1">
          <span className="block font-black text-slate-950 dark:text-white">{titleOf(r)}</span>
          <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{[r.city, r.district].filter(Boolean).join("، ")}</span>
        </span>
        <span className={cn("badge shrink-0", open && "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200")}>{requestStatusLabel(r, Date.now())}</span>
      </span>
      {r.note && <span className="line-clamp-2 text-sm text-slate-600 dark:text-slate-300">{r.note}</span>}
      <span className="mt-auto flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-slate-500">
        <span className="text-sm text-brand-700 dark:text-brand-300">حتى {formatPrice(r.budget)}</span>
        <span>{r.repliesCount > 0 && `الردود: ${r.repliesCount} · `}{r.createdAt && timeAgo(r.createdAt)}</span>
      </span>
    </Link>
  );
}

export function RequestsPage() {
  const { user, isAdmin } = useAuth();
  const proof = useMyBusiness();
  const office = proof.value?.status === "verified", sees = office || isAdmin;
  const [picked, setPicked] = useState<string | null>(null);
  const tab = !sees ? "mine" : picked ?? (office ? "open" : "mine");
  if (!user || (proof.loading && !isAdmin)) return <><SectionHead title="طلبات العقارات" /><Loading /></>;
  return (
    <>
      <SectionHead title="طلبات العقارات" />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        {sees ? <Chips options={{ open: "طلبات الباحثين", mine: "طلباتي" }} value={tab} onChange={setPicked} /> : <span />}
        {askButton}
      </div>
      {tab === "open" ? <OpenRequests uid={user.uid} city={office ? proof.value!.city : ""} /> : <MyRequests uid={user.uid} />}
    </>
  );
}

function MyRequests({ uid }: { uid: string }) {
  const [run, setRun] = useState(0);
  const { value, loading, failed } = useWatch<PropertyRequest[]>(`requests:${uid}:${run}`, (cb, err) => watchMyRequests(uid, cb, err));
  if (loading) return <Loading />;
  if (failed) return <Message icon={FileX} text={FAILED} action={<Retry onClick={() => setRun(run + 1)} />} />;
  if (!value?.length)
    return <Message icon={ClipboardList} text="لم تجد ما تبحث عنه؟ اكتب ما تريده، وترد عليك المكاتب والشركات العقارية الموثقة." />;
  return <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">{value.map((r) => <RequestCard key={r.id} request={r} />)}</div>;
}

/** For an office the list starts with its own city. */
function OpenRequests({ uid, city: start }: { uid: string; city: string }) {
  const [city, setCity] = useState(start);
  const [purpose, setPurpose] = useState<string | null>(null);
  const feed = useList(`open:${city}:${purpose}`, (c) => fetchOpenRequests({ city: city || null, purpose }, c), (r: PropertyRequest) =>
    r.ownerId !== uid && isRequestOpen(r, Date.now()));
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-52"><CitySelect all value={city} onChange={setCity} /></div>
        <Chips all options={REQUEST_PURPOSES} value={purpose} onChange={setPurpose} />
      </div>
      <ListGrid feed={feed} failedText={FAILED} empty={<Message icon={ClipboardList} text="لا توجد طلبات مفتوحة هنا حالياً" />}
        card={(r) => <RequestCard key={r.id} request={r} />} />
    </div>
  );
}

/* -------------------------------- new request -------------------------------- */
/** Starts with what the person was searching for. */
function startOf(params: Record<string, string>): Doc {
  const q = parseQuery(params);
  let d: Doc = {};
  for (const [k, v] of Object.entries({
    purpose: q.purpose, propertyType: q.type, rentPeriod: q.period, city: q.city, budget: q.priceMax, rooms: requestTakesRooms(q.type) ? q.rooms : null,
  })) d = setRequestField(d, k, v);
  return d;
}

export function NewRequest() {
  const router = useRouter();
  const toast = useToast();
  const params = useSearchParams().toString();
  const [id] = useState(() => crypto.randomUUID());
  const [d, setD] = useState<Doc>(() => startOf(Object.fromEntries(new URLSearchParams(params))));
  const [typed, setTyped] = useState<Record<string, string>>(() => ({ budget: String(d.budget ?? ""), rooms: String(d.rooms ?? "") }));
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const problems = validateRequest(d);
  const set = (field: string, value: unknown) => {
    const next = setRequestField(d, field, value);
    setD(next);
    if (!("rooms" in next) && field !== "rooms") setTyped((t) => ({ ...t, rooms: "" }));
    setRefused(({ [field]: _, ...rest }) => rest);
  };
  const problem = (field: string) => {
    const code = refused[field] ?? (tried ? problems[field] : undefined);
    return code ? errorText(field, code) : null;
  };
  const send = async () => {
    setTried(true);
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    setBusy(true);
    try {
      await createRequest(id, d);
      toast.success("أُرسل طلبك. نُعلمك عندما يرد مكتب أو شركة.");
      router.replace(requestPath(id));
    } catch (e) {
      if (e instanceof PropertyCallError) setRefused(e.fields);
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  const choice = (field: string, label: string, options: Record<string, string>) => (
    <Group label={label} problem={problem(field)}>
      {Object.entries(options).map(([o, text]) => <Chip key={o} selected={d[field] === o} onClick={() => set(field, o)}>{text}</Chip>)}
    </Group>
  );
  const number = (field: string, label: string) => (
    <Field label={label} problem={problem(field)}>
      <input className="input" inputMode="numeric" value={typed[field]} aria-invalid={!!problem(field)}
        onChange={(e) => (setTyped({ ...typed, [field]: e.target.value }), set(field, numberOf(e.target.value)))} />
    </Field>
  );
  return (
    <>
      <SectionHead title="اطلب عقاراً" />
      <form className="mx-auto max-w-2xl space-y-6" onSubmit={(e) => (e.preventDefault(), void send())}>
        <p className="card p-4 text-sm leading-7 text-slate-700 dark:text-slate-200">
          يصل طلبك إلى المكاتب والشركات العقارية الموثقة فقط، ولا يظهر لهم رقم هاتفك. أنت تختار من تراسل.
        </p>
        {choice("purpose", "الغرض", REQUEST_PURPOSES)}
        {d.purpose === "rent" && choice("rentPeriod", "مدة الإيجار", RENT_PERIODS)}
        {choice("propertyType", "نوع العقار", PROPERTY_TYPES)}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="المدينة" problem={problem("city")}><CitySelect value={String(d.city ?? "")} onChange={(v) => set("city", v)} /></Field>
          <Field label="الحي أو المنطقة (اختياري)" problem={problem("district")}>
            <input className="input" maxLength={LIMITS.districtMax} value={String(d.district ?? "")} onChange={(e) => set("district", e.target.value)} />
          </Field>
          {number("budget", `أقصى ميزانية (${CURRENCY})`)}
          {requestTakesRooms(d.propertyType) && number("rooms", "عدد الغرف (اختياري)")}
        </div>
        <Field label="تفاصيل أخرى (اختياري)" problem={problem("note")}>
          <textarea className="input" rows={4} maxLength={REQUEST_LIMITS.noteMax} placeholder="مثل: قريب من مدرسة، دور أرضي"
            value={String(d.note ?? "")} onChange={(e) => set("note", e.target.value)} />
        </Field>
        <button type="submit" className="btn-action w-full" disabled={busy}>{busy ? <Loader2 size={18} className="animate-spin" /> : "إرسال الطلب"}</button>
      </form>
    </>
  );
}

/* -------------------------------- one request -------------------------------- */
export function RequestDetails({ id }: { id: string }) {
  const { user } = useAuth();
  const proof = useMyBusiness();
  const { value: r, loading, failed } = useWatch<PropertyRequest>(`request:${id}`, (cb, err) => watchRequest(id, cb, err));
  const { can } = useAdminRole();
  const mine = !!r && r.ownerId === user?.uid;
  const now = Date.now();
  if (loading || failed || !r)
    return (
      <>
        <SectionHead title="طلب عقار" />
        {loading ? <Loading />
          : failed ? <Message icon={FileX} text={FAILED} action={<Retry onClick={() => window.location.reload()} />} />
            : <Message icon={FileX} text="لم يعد هذا الطلب متاحاً" action={<Link href={REQUESTS_PATH} className="btn-primary">طلبات العقارات</Link>} />}
      </>
    );
  const facts: [string, string][] = [["المدينة", [r.city, r.district].filter(Boolean).join("، ")], ["أقصى ميزانية", formatPrice(r.budget)]];
  if (r.rooms !== null) facts.push(["عدد الغرف", String(r.rooms)]);
  facts.push(["الردود", String(r.repliesCount)]);
  const open = isRequestOpen(r, now);
  return (
    <>
      <SectionHead title="طلب عقار" />
      <div className="mx-auto max-w-2xl space-y-7">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-xl font-black text-slate-950 dark:text-white">{titleOf(r)}</h2>
            <span className="badge">{requestStatusLabel(r, now)}</span>
          </div>
          {r.createdAt && <p className="mt-1 text-sm text-slate-500">{timeAgo(r.createdAt)}</p>}
          {mine && r.status === "removed" && r.reason && <p className="mt-2 whitespace-pre-line text-sm text-rose-600">{r.reason}</p>}
        </div>
        <Facts rows={facts} />
        {r.note && <Block title="تفاصيل أخرى"><p className="whitespace-pre-line break-words leading-8 text-slate-700 dark:text-slate-200">{r.note}</p></Block>}
        {!mine && open && user && proof.value?.status === "verified" && <Answer request={r} uid={user.uid} />}
        {mine && user && <Replies request={r} uid={user.uid} />}
        {open && (mine || can("listings.approve")) && <CloseRequest request={r} mine={mine} />}
      </div>
    </>
  );
}

function CloseRequest({ request: r, mine }: { request: PropertyRequest; mine: boolean }) {
  const toast = useToast(), confirm = useConfirm();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (why?: string) => {
    setBusy(true);
    try {
      await closeRequest(r.id, why);
      toast.success(why ? "أُزيل الطلب وأُبلغ صاحبه" : "أُغلق الطلب");
      setAsking(false);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const close = async () => {
    if (!mine) return setAsking(true);
    if (await confirm({ title: "إغلاق الطلب؟", message: "لا تصلك ردود جديدة بعد الإغلاق. الردود السابقة تبقى.", confirmLabel: "إغلاق الطلب" })) await run();
  };
  return (
    <>
      <button type="button" disabled={busy} className="btn-secondary text-rose-600 dark:text-rose-400" onClick={close}>{mine ? "إغلاق الطلب" : "إزالة الطلب"}</button>
      <Sheet open={asking} title="إزالة الطلب" onClose={() => setAsking(false)} busy={busy}>
        <div className="space-y-4">
          <Field label="سبب الإزالة، ويصل إلى صاحب الطلب">
            <textarea className="input" rows={3} maxLength={REQUEST_LIMITS.reasonMax} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
          <button type="button" className="btn-primary w-full" disabled={busy || reason.trim().length < REQUEST_LIMITS.reasonMin} onClick={() => run(reason.trim())}>إزالة الطلب</button>
        </div>
      </Sheet>
    </>
  );
}

/** The answers, for whoever asked: they choose whom to write to. */
function Replies({ request: r, uid }: { request: PropertyRequest; uid: string }) {
  const { value, loading, failed } = useWatch<RequestReply[]>(`replies:${r.id}`, (cb, err) => watchReplies(r.id, uid, "ownerId", cb, err));
  return (
    <Block title="الردود">
      {loading ? <Loading />
        : failed ? <Message icon={FileX} text={FAILED} action={<Retry onClick={() => window.location.reload()} />} />
          : !value?.length ? <p className="text-sm text-slate-500">لم يرد أحد بعد. نُعلمك عند أول رد.</p>
            : <div className="space-y-4">{value.map((a) => <Reply key={a.officeId} reply={a} />)}</div>}
    </Block>
  );
}

function Reply({ reply: a }: { reply: RequestReply }) {
  const advertiser = useAdvertiser(a.officeId);
  const [property, setProperty] = useState<Property | null>(null);
  useEffect(() => {
    let alive = true;
    setProperty(null);
    if (a.listingId) readProperty(a.listingId).then((p) => alive && p && isPropertyVisible(p.status, p.expiresAt, Date.now()) && setProperty(p)).catch(() => {});
    return () => void (alive = false);
  }, [a.listingId]);
  return (
    <article className="space-y-3 rounded-3xl border border-slate-200 p-3 dark:border-slate-700">
      <AdvertiserTile uid={a.officeId} advertiser={{ ...advertiser, name: a.businessName || advertiser.name }} line="مكتب أو شركة موثقة" />
      <p className="whitespace-pre-line break-words px-1 leading-7 text-slate-800 dark:text-slate-100">{a.message}</p>
      {property && <Block title="عرض العقار المقترح"><div className="max-w-sm"><PropertyCard property={property} /></div></Block>}
      <div className="flex items-center justify-between gap-3">
        <ChatButton ownerId={a.officeId} advertiser={advertiser} property={property ?? undefined} />
        {a.updatedAt && <span className="text-xs text-slate-500">{timeAgo(a.updatedAt)}</span>}
      </div>
    </article>
  );
}

/** The answer of this office, which it may change. */
function Answer({ request: r, uid }: { request: PropertyRequest; uid: string }) {
  const sent = useWatch<RequestReply[]>(`my-reply:${r.id}`, (cb, err) => watchReplies(r.id, uid, "officeId", cb, err));
  const before = sent.value?.[0] ?? null;
  if (sent.loading) return <Loading />;
  if (sent.failed) return <Message icon={FileX} text={FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  return <AnswerForm key={before?.updatedAt ?? "new"} request={r} uid={uid} before={before} />;
}

function AnswerForm({ request: r, uid, before }: { request: PropertyRequest; uid: string; before: RequestReply | null }) {
  const toast = useToast();
  const [message, setMessage] = useState(before?.message ?? "");
  const [listingId, setListingId] = useState(before?.listingId ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const mine = useFeed(`reply:${uid}`, (c) => fetchMine(uid, c));
  // The ones that fit the request first.
  const options = useMemo(() => {
    const fit = (p: Property) => Number(p.purpose === r.purpose) + Number(p.propertyType === r.propertyType) + Number(p.city === r.city);
    return [...mine.items].sort((a, b) => fit(b) - fit(a));
  }, [mine.items, r]);
  const problem = replyProblem(message);
  const send = async () => {
    setTried(true);
    if (problem) return;
    setBusy(true);
    try {
      await replyToRequest(r.id, message.trim(), listingId || null);
      toast.success("أُرسل ردك إلى صاحب الطلب");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <section className="card space-y-4 p-4">
      <div>
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-950 dark:text-white">
          {before && <CheckCircle2 size={19} className="text-emerald-600" />} {before ? "أرسلت رداً، ويمكنك تعديله" : "ردك على الطلب"}
        </h2>
        <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">يصل ردك إلى صاحب الطلب، وهو من يبدأ المحادثة إن أراد.</p>
      </div>
      <Field label="ماذا لديك له؟" problem={tried ? problem : null}>
        <textarea className="input" rows={4} maxLength={REQUEST_LIMITS.messageMax} value={message} onChange={(e) => setMessage(e.target.value)} />
      </Field>
      <Field label="أرفق عقاراً من إعلاناتك (اختياري)">
        <select className="input" value={listingId} onChange={(e) => setListingId(e.target.value)}>
          <option value="">بدون عقار</option>
          {listingId && !options.some((p) => p.id === listingId) && <option value={listingId}>العقار الذي أرفقته سابقاً</option>}
          {options.map((p) => <option key={p.id} value={p.id}>{p.title}، {formatPrice(p.price)}</option>)}
        </select>
        {mine.hasMore && !mine.loading && <button type="button" className="btn-ghost mt-1" onClick={mine.loadMore}>عرض المزيد من إعلاناتي</button>}
      </Field>
      <button type="button" className="btn-primary w-full" disabled={busy} onClick={send}>
        {busy ? <Loader2 size={18} className="animate-spin" /> : <><Send size={16} /> {before ? "حفظ التعديل" : "إرسال الرد"}</>}
      </button>
    </section>
  );
}
