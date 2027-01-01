"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  BadgeCheck, BadgeX, ChartColumn, ChevronLeft, Clock, Crown, ImagePlus, Link2, Loader2, Package, Pencil, QrCode, Store as StoreIcon, Trash2, type LucideIcon,
} from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { PhotoThumb } from "@/components/listing-images/photo-thumb";
import { editPhoto } from "@/lib/media/edit-photo";
import { SmartImage } from "@/components/listing-images/smart-image";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useStore, useWatch } from "@/hooks/electronics/use-electronics";
import {
  CallError, claimSlug, deleteStore, errorMessage, requestBadge, saveStore, watchBadge, watchStoreChange,
  type BadgeRequest, type Files, type MyStore, type StoreChange, type Uploaded,
} from "@/lib/electronics/client";
import { CITIES, STORE_LIMITS, STORE_SLUGS_MAX, VERIFICATION_LIMITS, isStoreSlug, latinDigits, validateStore, type Errors } from "@/lib/electronics/core";
import { isLocalFile, parsePhone, storeErrorText } from "@/lib/electronics/form";
import { storeLink, storePath } from "@/lib/electronics/text";
import { Strip } from "./owner-tools";
import { StoreQrSheet, StoreStrip } from "./store-tools";
import { Avatar, LOAD_FAILED, Loading, Message, Retry, SectionHead, VerifiedMark } from "./ui";

/** The signed-in account's store for a page. Never the empty form after a failed read: saving it would replace the store. */
function OwnStore({ title, children }: { title: string; children: (uid: string, s: MyStore | null) => ReactNode }) {
  const { user } = useAuth();
  const store = useStore(user?.uid);
  return (
    <>
      <SectionHead title={title} />
      <div className="mx-auto max-w-2xl">
        {store.failed ? <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />
          : !user || store.loading ? <Loading /> : children(user.uid, store.value)}
      </div>
    </>
  );
}
const useStoreChange = (uid: string) => useWatch<StoreChange>(`change ${uid}`, (cb, onErr) => watchStoreChange(uid, cb, onErr));

/* ------------------------------ my store ------------------------------ */
export const MyStorePage = () => <OwnStore title="متجري">{(uid, s) => <Manage uid={uid} store={s} />}</OwnStore>;

function Tile({ icon: Icon, title, note, href, onClick }: { icon: LucideIcon; title: string; note: string; href?: string; onClick?: () => void }) {
  const className = "card flex w-full items-center gap-3 p-4 text-right transition hover:border-brand-300";
  const inside = (
    <>
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700 dark:bg-brand-900/40 dark:text-brand-200"><Icon size={21} /></span>
      <span className="min-w-0 flex-1">
        <span className="block font-black text-slate-900 dark:text-white">{title}</span>
        <span className="block break-words text-xs text-slate-500 dark:text-slate-400">{note}</span>
      </span>
      <ChevronLeft size={18} className="shrink-0 text-slate-400" aria-hidden="true" />
    </>
  );
  return href ? <Link href={href} className={className}>{inside}</Link> : <button type="button" onClick={onClick} className={className}>{inside}</button>;
}

function Manage({ uid, store: s }: { uid: string; store: MyStore | null }) {
  const change = useStoreChange(uid).value;
  const toast = useToast();
  const confirm = useConfirm();
  const [sheet, setSheet] = useState<"slug" | "qr" | null>(null);
  const [busy, setBusy] = useState(false);
  if (!s) {
    return (
      <Message icon={StoreIcon} text="أنشئ متجراً باسمك وشعارك. تنتقل إليه كل منتجاتك، ويتابعه الزبائن، وتحصل على رابط ورمز QR خاص به."
        action={<Link href="/electronics/my-store/edit" className="btn-action">إنشاء متجر</Link>} />
    );
  }
  const remove = async () => {
    const ok = await confirm({
      title: "حذف المتجر؟", message: "تُحذف صفحة المتجر وبياناته وطلب توثيقه. تبقى منتجاتك منشورة باسمك الشخصي.", confirmLabel: "حذف", tone: "danger",
    });
    if (!ok) return;
    setBusy(true);
    try {
      await deleteStore();
      toast.success("حُذف المتجر");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const stopped = s.status === "suspended";
  return (
    <div className="space-y-3">
      <Link href={storePath(s)} className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
        <Avatar name={s.name} src={s.logo ?? ""} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-black text-slate-900 dark:text-white">{s.name}</span>
          {s.verified ? <VerifiedMark /> : <span className="text-xs text-slate-500 dark:text-slate-400">{s.city}</span>}
        </span>
        <span className="text-xs font-bold text-brand-700 dark:text-brand-300">صفحة المتجر</span>
      </Link>
      {(s.status !== "approved" || s.needsRecheck || change?.rejected) && <StoreStrip store={s} change={change} />}
      {/* A stopped store only waits for staff. */}
      {!stopped && <Tile href="/electronics/my-store/edit" icon={Pencil} title="بيانات المتجر" note="الاسم والشعار والغلاف والعنوان والتواصل" />}
      <Tile href="/electronics/mine" icon={Package} title="إدارة المنتجات" note="إضافة منتجاتك وتعديلها وإخفاؤها" />
      <Tile href="/electronics/stats" icon={ChartColumn} title="إحصائياتي" note="المشاهدات والتواصل وأكثر الأوقات نشاطاً" />
      {s.visible && <Tile href="/electronics-plans" icon={Crown} title="اشتراك المتجر" note="إعلانات أكثر، وتمييز وعروض فلاش مجانية" />}
      {s.status === "approved" && (
        <>
          <Tile onClick={() => setSheet("slug")} icon={Link2} title="رابط المتجر" note={s.slug ? storeLink(s).replace("https://", "") : "اختر رابطاً قصيراً يسهل حفظه"} />
          {s.visible && <Tile onClick={() => setSheet("qr")} icon={QrCode} title="رمز QR للمتجر" note="اطبعه ليفتح الزبائن متجرك بهواتفهم" />}
        </>
      )}
      {!stopped && (
        <>
          <Tile href="/electronics/my-store/badge" icon={BadgeCheck} title="توثيق المتجر" note={s.verified ? "متجرك موثّق" : "أثبت أن المتجر لك لتظهر علامة التوثيق"} />
          <div className="pt-3 text-center">
            <button type="button" disabled={busy} onClick={remove} className="btn-ghost text-rose-600 dark:text-rose-400"><Trash2 size={16} /> حذف المتجر</button>
          </div>
        </>
      )}
      <SlugSheet store={s} open={sheet === "slug"} onClose={() => setSheet(null)} />
      <StoreQrSheet store={s} open={sheet === "qr"} onClose={() => setSheet(null)} />
    </div>
  );
}

const SLUG_RULE = "من 3 إلى 30 حرفاً إنجليزياً أو رقماً، ويمكن وضع - بينها. بعض الأسماء محجوز.";

function SlugSheet({ store: s, open, onClose }: { store: MyStore; open: boolean; onClose: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setText(s.slug ?? "");
    setError(null);
    // Only when it opens: what is typed stays.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const save = async () => {
    const slug = text.trim().toLowerCase();
    if (slug === s.slug) return onClose();
    if (!isStoreSlug(slug)) return setError(SLUG_RULE);
    setBusy(true);
    try {
      await claimSlug(slug);
      toast.success("حُفظ رابط متجرك");
      onClose();
    } catch (e) {
      setError(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <Sheet open={open} title="رابط المتجر" onClose={onClose} busy={busy}>
      <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), void save())}>
        <label className="block">
          <span dir="ltr" className="mb-2 block text-left text-xs text-slate-500 dark:text-slate-400">www.bratshocar.com/electronics/s/</span>
          <input autoFocus dir="ltr" className="input" maxLength={30} autoCapitalize="none" autoCorrect="off" spellCheck={false} value={text} aria-label="رابط المتجر" aria-invalid={!!error}
            onChange={(e) => (setText(e.target.value), setError(null))} />
        </label>
        {error ? <p role="alert" className="text-sm font-bold text-rose-600">{error}</p> : <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">{SLUG_RULE}</p>}
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">لكل متجر {STORE_SLUGS_MAX} روابط على الأكثر. إن غيّرت الرابط يبقى القديم يفتح متجرك، فلا تضيع الرموز المطبوعة.</p>
        <button type="submit" className="btn-primary w-full" disabled={busy}>{busy ? <Loader2 className="animate-spin" size={18} /> : "حفظ الرابط"}</button>
      </form>
    </Sheet>
  );
}

/* ------------------------------ edit ------------------------------ */
export const StoreEditPage = () => <OwnStore title="بيانات المتجر">{(uid, s) => <OpenEdit key={uid} uid={uid} store={s} />}</OwnStore>;

/** The form opens with the name and pictures that wait for a reviewer: saving the shown ones would withdraw them. */
function OpenEdit({ uid, store: s }: { uid: string; store: MyStore | null }) {
  const read = useStoreChange(uid);
  // Kept once made: what arrives later, also from its own save, must not change the form.
  const [start, setStart] = useState<{ store: MyStore | null; waiting: StoreChange | null } | null>(null);
  const waits = s?.needsRecheck === true;
  const change = read.value;
  const matches = change !== null && !change.rejected && change.revision === s?.revision;
  const ready = !waits || matches;
  useEffect(() => {
    if (!start && ready) setStart({ store: s, waiting: waits ? change : null });
  }, [start, ready, waits, s, change]);
  if (start) return start.store?.status === "suspended" ? <StoreStrip store={start.store} /> : <EditForm uid={uid} {...start} />;
  if (read.failed) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  return <Loading />;
}

const TEXTS = ["name", "address", "hours", "bio", "phone", "whatsapp"] as const;
const PICTURES = ["logo", "cover"] as const;

function EditForm({ uid, store: s, waiting }: { uid: string; store: MyStore | null; waiting: StoreChange | null }) {
  const router = useRouter();
  const toast = useToast();
  const [d, setD] = useState<Record<string, string>>(() => ({
    ...Object.fromEntries(TEXTS.map((k) => [k, s?.[k] ?? ""])), city: s?.city ?? "", ...(waiting && { name: waiting.name }),
  }));
  const [pictures, setPictures] = useState<Record<string, string | null>>({ logo: (waiting ?? s)?.logo ?? null, cover: (waiting ?? s)?.cover ?? null });
  const files = useRef<Files>({});
  const uploaded = useRef<Uploaded>({});
  const [tried, setTried] = useState(false);
  const [refused, setRefused] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const saved = useRef(false);
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => !saved.current && e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const data = { ...Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.trim() || null])), ...pictures };
  // A new picture has no link yet, so it is not checked as one.
  const problems = validateStore({ ...data, ...Object.fromEntries(PICTURES.filter((k) => pictures[k] && isLocalFile(pictures[k] as string)).map((k) => [k, null])) });
  const touched = (k: string) => {
    setDirty(true);
    setRefused(({ [k]: _, ...rest }) => rest);
  };
  const set = (k: string, v: string) => (setD({ ...d, [k]: v }), touched(k));
  const setPicture = (k: string, v: string | null) => (setPictures((all) => ({ ...all, [k]: v })), touched(k));
  const pick = async (k: string, picked: File | undefined) => {
    if (!picked) return;
    if (!/^image\//.test(picked.type)) return toast.warning("اختر صوراً فقط");
    const file = await editPhoto(picked, k === "cover" ? "cover" : "logo");
    if (!file) return;
    const key = `local:${crypto.randomUUID()}`;
    files.current[key] = file;
    setPicture(k, key);
  };
  const save = async () => {
    setTried(true);
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    setBusy(true);
    try {
      const r = await saveStore(uid, data, s?.revision ?? null, files.current, uploaded.current);
      saved.current = true;
      toast.success(r.waiting ? "حُفظ التعديل. يظهر الاسم أو الصور الجديدة بعد موافقتنا."
        : r.status === "pending" ? "حُفظ متجرك، ونراجعه قبل أن يظهر للآخرين" : "حُفظت بيانات متجرك");
      router.push("/electronics/my-store");
    } catch (e) {
      if (e instanceof CallError) setRefused(e.fields);
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };

  const problem = (k: string) => {
    const code = refused[k] ?? (tried ? problems[k] : undefined);
    return code && <p role="alert" className="mt-1.5 text-xs font-bold text-rose-600 dark:text-rose-400">{storeErrorText(k, code)}</p>;
  };
  const picture = (k: string, ratio: number, alt: string) => {
    const at = pictures[k];
    return at && (files.current[at] ? <PhotoThumb file={files.current[at]} alt={alt} boxRatio={ratio} /> : <SmartImage src={at} alt={alt} boxRatio={ratio} sizes="640px" />);
  };
  const pictureButtons = (k: string, add: string) => (
    <div className="flex flex-wrap gap-2">
      <label className="btn-secondary cursor-pointer focus-within:ring-4 focus-within:ring-brand-100">
        <ImagePlus size={16} /> {pictures[k] ? "تغيير الصورة" : add}
        <input type="file" accept="image/*" className="sr-only" onChange={(e) => (pick(k, e.target.files?.[0]), (e.target.value = ""))} />
      </label>
      {pictures[k] && <button type="button" className="btn-ghost text-rose-600" onClick={() => setPicture(k, null)}>إزالة</button>}
    </div>
  );
  const field = (k: (typeof TEXTS)[number], label: string, o: { hint?: string; max?: number; lines?: number; tel?: boolean } = {}) => {
    const props = {
      className: "input", value: d[k], placeholder: o.hint, maxLength: o.max, "aria-invalid": !!(refused[k] ?? (tried ? problems[k] : undefined)),
      onChange: (e: { target: { value: string } }) => set(k, o.tel ? parsePhone(latinDigits(e.target.value)) : e.target.value),
    };
    return (
      <label className="block">
        <span className="label">{label}</span>
        {o.lines ? <textarea rows={o.lines} {...props} /> : <input {...props} dir={o.tel ? "ltr" : "auto"} {...(o.tel && { type: "tel" })} />}
        {problem(k)}
      </label>
    );
  };
  return (
    <form onSubmit={(e) => (e.preventDefault(), void save())}>
      <fieldset disabled={busy} className="space-y-5">
        <legend className="sr-only">بيانات المتجر</legend>
        <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">
          {s?.status === "approved" ? "الاسم والشعار والغلاف الجديدة تظهر بعد موافقتنا، وتبقى السابقة ظاهرة حتى ذلك الوقت. بقية البيانات تتغيّر فوراً."
            : "تظهر هذه البيانات لكل من يفتح متجرك."}
        </p>
        <div className="space-y-3">
          <div className="relative h-36 overflow-hidden rounded-3xl bg-gradient-to-bl from-brand-600 via-brand-800 to-ink sm:h-48">{picture("cover", 3, "غلاف المتجر")}</div>
          {pictureButtons("cover", "أضف صورة غلاف")}
          {problem("cover")}
        </div>
        <div className="flex items-center gap-4">
          <div className="relative grid h-20 w-20 shrink-0 place-items-center overflow-hidden rounded-full bg-brand-100 text-2xl font-black text-brand-700">
            {picture("logo", 1, "شعار المتجر") || d.name.trim().charAt(0) || "م"}
          </div>
          <div>{pictureButtons("logo", "أضف شعاراً")}{problem("logo")}</div>
        </div>
        {field("name", "اسم المتجر", { max: STORE_LIMITS.nameMax })}
        <label className="block">
          <span className="label">المدينة</span>
          <select className="input" value={d.city} onChange={(e) => set("city", e.target.value)}>
            <option value="">اختر المدينة</option>
            {d.city && !CITIES.includes(d.city) && <option>{d.city}</option>}
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
          {problem("city")}
        </label>
        {field("address", "العنوان (اختياري)", { hint: "الشارع وأقرب معلم", max: STORE_LIMITS.addressMax })}
        {field("hours", "أوقات العمل (اختياري)", { hint: "السبت إلى الخميس من 9 إلى 6", max: STORE_LIMITS.hoursMax })}
        {field("bio", "نبذة (اختياري)", { hint: "ماذا تبيع وما الذي يميّز متجرك", max: STORE_LIMITS.bioMax, lines: 4 })}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("phone", "رقم الاتصال (اختياري)", { max: 20, tel: true })}
          {field("whatsapp", "رقم واتساب (اختياري)", { max: 20, tel: true })}
        </div>
        <p className="text-xs leading-6 text-slate-500 dark:text-slate-400">يظهر الرقم لكل من يفتح متجرك. اتركه فارغاً لتكفي المحادثة داخل التطبيق.</p>
        <button type="submit" className="btn-action w-full">
          {busy ? <Loader2 className="animate-spin" size={18} /> : s?.status === "approved" ? "حفظ التعديلات" : "إرسال للمراجعة"}
        </button>
      </fieldset>
    </form>
  );
}

/* ------------------------------ badge ------------------------------ */
export const StoreBadgePage = () => <OwnStore title="توثيق المتجر">{(uid, s) => <Badge uid={uid} store={s} />}</OwnStore>;

function Badge({ uid, store: s }: { uid: string; store: MyStore | null }) {
  const read = useWatch<BadgeRequest>(`badge ${uid}`, (cb, onErr) => watchBadge(uid, cb, onErr));
  const back = <Link href="/electronics/my-store" className="btn-primary">متجري</Link>;
  if (!s) return <Message icon={StoreIcon} text="أنشئ متجرك أولاً ثم اطلب توثيقه" action={<Link href="/electronics/my-store/edit" className="btn-action">إنشاء متجر</Link>} />;
  if (s.verified) return <Message icon={BadgeCheck} text="متجرك موثّق" action={back} />;
  if (read.failed) return <Message icon={BadgeCheck} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (read.loading) return <Loading />;
  const status = read.value?.status;
  if (status === "pending") return <Message icon={Clock} text="طلب التوثيق قيد المراجعة. نرسل لك إشعاراً بالنتيجة." action={back} />;
  // The badge is there again as soon as the store is shown.
  if (status === "verified") return <Message icon={Clock} text="متجرك موثّق، وتظهر العلامة عندما يكون المتجر منشوراً." action={back} />;
  if (status === "suspended") return <Message icon={BadgeX} text="سحبت الإدارة توثيق هذا المتجر. راسل الدعم إن أردت الاعتراض." action={back} />;
  return <BadgeForm uid={uid} refusedWhy={read.value?.reviewReason ?? null} />;
}

function BadgeForm({ uid, refusedWhy }: { uid: string; refusedWhy: string | null }) {
  const toast = useToast();
  const [papers, setPapers] = useState<string[]>([]);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const files = useRef<Files>({});
  const uploaded = useRef<Uploaded>({});
  const add = (list: FileList | null) => {
    const picked = Array.from(list ?? []);
    const good = picked.filter((f) => /^image\//.test(f.type));
    const room = VERIFICATION_LIMITS.documents - papers.length;
    if (good.length < picked.length) toast.warning("اختر صوراً فقط");
    if (good.length > room) toast.warning(`أُضيفت أول الصور فقط. الحد ${VERIFICATION_LIMITS.documents} صور.`);
    const keys = good.slice(0, room).map((file) => {
      const key = `local:${crypto.randomUUID()}`;
      files.current[key] = file;
      return key;
    });
    setPapers([...papers, ...keys]);
  };
  const send = async () => {
    if (!papers.length) return toast.warning("أضف صورة مستند واحد على الأقل");
    setBusy(true);
    try {
      // The page follows the stored request, so it changes by itself.
      await requestBadge(uid, papers, note, files.current, uploaded.current);
      toast.success("أُرسل طلب التوثيق");
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <form onSubmit={(e) => (e.preventDefault(), void send())}>
      <fieldset disabled={busy} className="space-y-5">
        <legend className="sr-only">طلب التوثيق</legend>
        {refusedWhy && <Strip title="لم نقبل الطلب السابق" why={refusedWhy} />}
        <div>
          <p className="text-sm leading-7 text-slate-700 dark:text-slate-200">أرسل صوراً واضحة لما يثبت أن المتجر لك، مثل السجل التجاري أو الرخصة أو عقد المحل.</p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">يرى المستندات فريق المراجعة فقط، ولا تظهر في صفحة المتجر.</p>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {papers.map((k, i) => (
            <div key={k} className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100 dark:bg-slate-800">
              <PhotoThumb file={files.current[k]} alt={`المستند ${i + 1}`} boxRatio={4 / 3} />
              <button type="button" onClick={() => setPapers(papers.filter((x) => x !== k))} aria-label={`حذف المستند ${i + 1}`}
                className="absolute left-1.5 top-1.5 grid h-9 w-9 place-items-center rounded-full bg-black/60 text-white"><Trash2 size={15} /></button>
            </div>
          ))}
          {papers.length < VERIFICATION_LIMITS.documents && (
            <label className="flex min-h-28 cursor-pointer flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand-300 p-3 text-sm font-bold text-brand-700 focus-within:ring-4 focus-within:ring-brand-100 hover:bg-brand-50 dark:text-brand-300 dark:hover:bg-brand-900/20">
              <ImagePlus size={24} /> أضف صورة مستند
              <input type="file" accept="image/*" multiple className="sr-only" onChange={(e) => (add(e.target.files), (e.target.value = ""))} />
            </label>
          )}
        </div>
        <label className="block">
          <span className="label">ملاحظة للمراجع (اختياري)</span>
          <textarea rows={3} className="input" maxLength={VERIFICATION_LIMITS.noteMax} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <button type="submit" className="btn-action w-full">{busy ? <Loader2 className="animate-spin" size={18} /> : "إرسال طلب التوثيق"}</button>
      </fieldset>
    </form>
  );
}
