"use client";
import clsx from "clsx";
import { Copy, ExternalLink, FileText, Film, Image as ImageIcon, RefreshCw, Search, SlidersHorizontal, Undo2 } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PLACEHOLDERS, POST_PLACEHOLDERS } from "@/lib/automation/placeholders";
import { normalizeText } from "@/lib/automation/text";
import { useI18n } from "@/lib/i18n/client";
import { approvalL, intentL, platformL, postKindL, processingL, sourceL } from "@/lib/i18n/labels";
import { ApiError, api, type Json, useApi } from "@/lib/ui/api";
import { PLATFORMS, POST_INTENTS, POST_KINDS, type CommentDoc, type ListingFacts, type Mode, type Platform, type PostIntent, type PostKind, type PostSettings } from "@/types";
import { CommentPanel, ConnectLink, useShown } from "./comments";
import { useSession } from "./session";
import { PostTester } from "./tester";
import { Button, btn, Confirm, Dialog, Empty, Field, Load, Notice, PageHead, PlatformIcon, Switch, Tag, useAction } from "./ui";

interface PostRow { id: string; accountId: string; accountName: string; platform: Platform; text: string; permalink: string | null; hasImage: boolean; kind: PostKind | null; publishedAt: string | null; commentsCount: number | null; enabled: boolean | null; requireApproval: boolean; hasTemplate: boolean; templateLevel: "post" | "account" | "general" }
interface AccountInfo { id: string; name: string; platform: Platform; status: string; automationEnabled: boolean; mode: Mode; replyTemplate: string; syncedAt: string | null }
interface Data { accounts: AccountInfo[]; generalReply: string; posts: PostRow[] }
interface SyncResult { accountId: string; name: string; found: number; next: string | null; error: "reconnect" | "platform" | null }
const SHOW = 30, STALE = 15 * 60000;

export function PostsPage() {
  const { t } = useI18n(), [tab, setTab] = useState<"posts" | "log">("posts");
  return <>
    <PageHead title={t("إدارة المنشورات والردود", "Posts and replies")} note={t("لكل منشور رده وإعداداته. تشغيل منشور لا يغيّر أي منشور آخر.", "Every post has its own reply and settings. Switching one on changes no other post.")} />
    <div role="tablist" className="mb-6 flex gap-6 border-b border-line">{([["posts", t("المنشورات", "Posts")], ["log", t("سجل الردود", "Reply log")]] as const).map(([k, l]) => <button key={k} type="button" role="tab" id={`tab-${k}`} aria-selected={tab === k} aria-controls={`panel-${k}`} onClick={() => setTab(k)} className={clsx("-mb-px h-11 border-b-2 px-1 font-medium", tab === k ? "border-royal-600 text-royal-700" : "border-transparent text-ink-soft hover:text-ink")}>{l}</button>)}</div>
    <div role="tabpanel" id={`panel-${tab}`} aria-labelledby={`tab-${tab}`}>{tab === "posts" ? <Posts /> : <ReplyLog />}</div>
  </>;
}

export function Thumb({ p, className = "size-16 sm:size-20" }: { p: Pick<PostRow, "id" | "hasImage" | "kind">; className?: string }) {
  const { base } = useSession(), [bad, setBad] = useState(false);
  const Icon = p.kind === "video" || p.kind === "reel" ? Film : p.kind === "text" || p.kind === "link" ? FileText : ImageIcon;
  return <span className={clsx("relative grid shrink-0 place-items-center overflow-hidden rounded-lg bg-royal-50 text-royal-400", className)}>
    {/* eslint-disable-next-line @next/next/no-img-element -- a private, signed-in address; the image optimiser cannot read it */}
    {p.hasImage && !bad ? <img src={`${base}/posts/${p.id}/image`} alt="" loading="lazy" decoding="async" onError={() => setBad(true)} className="absolute inset-0 size-full object-cover" /> : <Icon className="size-6" aria-hidden />}
    {p.hasImage && !bad && Icon === Film && <span className="absolute bottom-1 end-1 rounded bg-black/70 p-0.5 text-white"><Film className="size-3.5" aria-hidden /></span>}
  </span>;
}

function StateTag({ p }: { p: Pick<PostRow, "enabled" | "requireApproval"> }) {
  const { t } = useI18n();
  if (p.enabled === false) return <Tag tone="bad">{t("الرد متوقف", "Replies off")}</Tag>;
  if (p.requireApproval) return <Tag tone="wait">{t("بموافقتك", "With approval")}</Tag>;
  return p.enabled ? <Tag tone="ok">{t("الرد التلقائي يعمل", "Automatic replies on")}</Tag> : <Tag>{t("يتبع الحساب", "Follows the account")}</Tag>;
}

const NONE = { q: "", platform: "", accountId: "", from: "", to: "", state: "", kind: "", template: "" };
/** The calendar day in Libya, to match the dates on the screen. */
const day = (iso: string) => new Date(+new Date(iso) + 2 * 3600000).toISOString().slice(0, 10);

function Posts() {
  const { t, pick, n, date } = useI18n(), { base, can } = useSession(), admin = can("tenant_admin"), q = useApi<Data>(`${base}/posts`), sync = useAction(), one = useAction();
  const [f, setF] = useState(NONE), [show, setShow] = useState(false), [limit, setLimit] = useState(SHOW), [picked, setPicked] = useState<Set<string>>(new Set()), [open, setOpen] = useState<string | null>(null), [bulk, setBulk] = useState(false), [defaults, setDefaults] = useState(false), [reset, setReset] = useState(false);
  const [older, setOlder] = useState<{ accountId: string; after: string }[]>([]), [failed, setFailed] = useState<SyncResult[]>([]), [syncBusy, setSyncBusy] = useState(""), tried = useRef(false);
  const search = useDeferredValue(f.q), reload = q.reload, run = sync.run;

  const load = useCallback(async (next?: { accountId: string; after: string }[], quiet = false) => {
    setSyncBusy(next ? "older" : "new");
    await run(async () => {
      const r = await api<{ results: SyncResult[] }>(`${base}/posts/sync`, { method: "POST", body: next ? { older: next } : {} });
      setFailed(r.results.filter((x) => x.error));
      setOlder(r.results.filter((x) => x.next).map((x) => ({ accountId: x.accountId, after: x.next! })));
      await reload(true);
    }, quiet || next ? undefined : t("حُدّثت المنشورات.", "Posts updated."));
    setSyncBusy("");
  }, [base, reload, run, t]);
  // Posts are read from the platforms when the page opens, unless that happened a few minutes ago.
  useEffect(() => {
    if (!q.data || tried.current || !can("moderator")) return;
    tried.current = true;
    if (q.data.accounts.some((a) => a.status === "active" && (!a.syncedAt || +new Date(a.syncedAt) + STALE < Date.now()))) void load(undefined, true);
  }, [q.data, can, load]);

  const rows = useMemo(() => {
    const words = normalizeText(search).split(" ").filter(Boolean);
    return (q.data?.posts ?? []).filter((p) => (!f.platform || p.platform === f.platform) && (!f.accountId || p.accountId === f.accountId) && (!f.kind || p.kind === f.kind)
      && (!f.state || f.state === (p.enabled === null ? "account" : p.enabled ? "on" : "off")) && (!f.template || p.hasTemplate === (f.template === "yes"))
      && (!f.from || (!!p.publishedAt && day(p.publishedAt) >= f.from)) && (!f.to || (!!p.publishedAt && day(p.publishedAt) <= f.to))
      && (!words.length || words.every((w) => normalizeText(p.text).includes(w))));
  }, [q.data, search, f.platform, f.accountId, f.kind, f.state, f.template, f.from, f.to]);
  useEffect(() => { setLimit(SHOW); }, [search, f]);
  // What a filter hides cannot stay selected: an action must only reach posts the person can see in the list.
  useEffect(() => { setPicked((s) => { const seen = new Set(rows.map((r) => r.id)), next = [...s].filter((x) => seen.has(x)); return next.length === s.size ? s : new Set(next); }); }, [rows]);

  const all = rows.length > 0 && picked.size === rows.length, chosen = [...picked];
  const toggle = (id: string) => setPicked((s) => { const x = new Set(s); if (!x.delete(id)) x.add(id); return x; });
  const set = (k: keyof typeof NONE) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const used = Object.entries(f).filter(([k, v]) => k !== "q" && v).length;
  const sel = (k: keyof typeof NONE, label: string, options: [string, string][]) => <Field label={label}>{(p) => <select {...p} className="control" value={f[k]} onChange={set(k)}><option value="">{t("الكل", "All")}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>;
  const saved = () => { void reload(true); };
  const switchMany = (enabled: boolean) => one.run(() => saveMany(base, chosen, { enabled }), enabled ? t(`شُغّل الرد لعدد ${n(chosen.length)} من المنشورات.`, `Switched on for ${n(chosen.length)} posts.`) : t(`أُوقف الرد لعدد ${n(chosen.length)} من المنشورات.`, `Switched off for ${n(chosen.length)} posts.`)).then(saved);

  return <Load q={q}>{(d) => !d.accounts.length ? <Empty title={t("لا يوجد حساب مفعّل", "No account is switched on")} action={<ConnectLink />}>{t("اربط صفحة فيسبوك أو حساب انستغرام وفعّله، وستظهر منشوراته هنا.", "Connect and switch on a Facebook Page or Instagram account. Its posts then appear here.")}</Empty> : <>
    <div className="mb-3 flex flex-wrap gap-2">
      {can("moderator") && <Button small busy={syncBusy === "new"} disabled={sync.busy} onClick={() => load()}><RefreshCw className="size-4" aria-hidden />{t("تحديث المنشورات", "Update posts")}</Button>}
      <Button small onClick={() => setDefaults(true)}><FileText className="size-4" aria-hidden />{t("القوالب الافتراضية", "Default templates")}</Button>
    </div>
    {failed.map((x) => <Notice key={x.accountId} tone="bad">{x.error === "reconnect" ? t(`لا يمكن قراءة منشورات ${x.name}. أعد ربط الحساب.`, `The posts of ${x.name} cannot be read. Reconnect the account.`) : t(`لم ترسل المنصة منشورات ${x.name}. حاول بعد قليل.`, `The platform did not send the posts of ${x.name}. Try again shortly.`)}</Notice>)}
    {d.accounts.filter((a) => !a.automationEnabled).map((a) => <Notice key={a.id} tone="wait">{t(`الرد التلقائي متوقف لكل حساب ${a.name}، فتنتظر ردود جميع منشوراته موافقتك حتى تعيد تشغيله من إعدادات الحساب.`, `Automatic replies are off for the whole account ${a.name}, so replies on all its posts wait for you until you switch it on in the account settings.`)}</Notice>)}
    <search className="block">
      <div className="flex gap-2">
        <div className="relative min-w-0 flex-1"><Search className="pointer-events-none absolute start-3 top-3 size-5 text-ink-soft" aria-hidden /><input type="search" className="control !ps-10" value={f.q} onChange={set("q")} aria-label={t("ابحث في نص المنشورات", "Search the post text")} placeholder={t("ابحث في المنشورات", "Search posts")} /></div>
        <Button aria-expanded={show} aria-controls="post-filters" onClick={() => setShow(!show)}><SlidersHorizontal className="size-4" aria-hidden />{t("تصفية", "Filters")}{used > 0 && <span className="num">({used})</span>}</Button>
      </div>
      <div id="post-filters" hidden={!show} className="mt-3 rounded-xl bg-[#f5f7fc] p-4"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sel("platform", t("المنصة", "Platform"), PLATFORMS.map((x) => [x, pick(platformL[x])]))}
        {sel("accountId", t("الحساب", "Account"), d.accounts.map((a) => [a.id, `${a.name} (${pick(platformL[a.platform])})`]))}
        {sel("state", t("حالة الرد", "Reply status"), [["on", t("يعمل", "On")], ["off", t("متوقف", "Off")], ["account", t("يتبع الحساب", "Follows the account")]])}
        {sel("template", t("قالب خاص", "Own template"), [["yes", t("له قالب", "Has one")], ["no", t("بلا قالب", "Has none")]])}
        {sel("kind", t("نوع المنشور", "Post type"), POST_KINDS.map((x) => [x, pick(postKindL[x])]))}
        <Field label={t("نُشر من", "Published from")}>{(p) => <input {...p} type="date" className="control" max={f.to || undefined} value={f.from} onChange={set("from")} />}</Field>
        <Field label={t("نُشر حتى", "Published until")}>{(p) => <input {...p} type="date" className="control" min={f.from || undefined} value={f.to} onChange={set("to")} />}</Field>
        <div className="flex items-end"><Button disabled={!used && !f.q} onClick={() => setF(NONE)}>{t("مسح التصفية", "Clear filters")}</Button></div>
      </div></div>
    </search>

    {rows.length > 0 && <div className="sticky top-16 z-10 -mx-4 mt-3 flex flex-wrap items-center gap-2 border-b border-line bg-white px-4 py-2.5 lg:mx-0 lg:px-0">
      {admin && <Button small aria-pressed={all} onClick={() => setPicked(all ? new Set() : new Set(rows.map((r) => r.id)))}>{all ? t("إلغاء تحديد الكل", "Clear selection") : t("تحديد الكل", "Select all")}</Button>}
      <p className="num text-sm text-ink-soft" aria-live="polite">{picked.size ? t(`محدد ${n(picked.size)} من ${n(rows.length)}`, `${n(picked.size)} of ${n(rows.length)} selected`) : t(`${n(rows.length)} منشور`, `${n(rows.length)} posts`)}</p>
      {admin && picked.size > 0 && <div className="flex flex-wrap gap-2 sm:ms-auto">
        <Button small kind="primary" onClick={() => setBulk(true)}>{t("قالب وإعدادات", "Template and settings")}</Button>
        <Button small disabled={one.busy} onClick={() => switchMany(true)}>{t("تشغيل", "Switch on")}</Button><Button small disabled={one.busy} onClick={() => switchMany(false)}>{t("إيقاف", "Switch off")}</Button>
        {!all && <Button small kind="quiet" onClick={() => setPicked(new Set())}>{t("إلغاء التحديد", "Clear")}</Button>}
        <Button small kind="quiet" onClick={() => setReset(true)}><Undo2 className="size-4" aria-hidden />{t("إعادة لإعدادات الحساب", "Back to the account's settings")}</Button>
      </div>}
    </div>}

    {!rows.length ? <div className="mt-6">{sync.busy ? <Load q={{ data: null, error: null, loading: true, reload: () => {} }}>{() => null}</Load> : d.posts.length ? <Empty title={t("لا توجد نتائج", "No results")}>{t("جرب كلمة أخرى أو امسح التصفية.", "Try another word or clear the filters.")}</Empty> : <Empty title={t("لا توجد منشورات بعد", "No posts yet")}>{t("اضغط «تحديث المنشورات» لجلبها من حساباتك.", "Press “Update posts” to read them from your accounts.")}</Empty>}</div>
      : <ul>{rows.slice(0, limit).map((p) => { const name = p.text.trim().slice(0, 60) || t("منشور بلا نص", "Post without text"); return <li key={p.id} className={clsx("flex gap-3 border-b border-line py-4", picked.has(p.id) && "bg-royal-50")}>
        {admin && <label className="grid w-9 shrink-0 cursor-pointer place-items-center self-stretch"><input type="checkbox" className="size-5 accent-royal-600" checked={picked.has(p.id)} onChange={() => toggle(p.id)} aria-label={t(`تحديد: ${name}`, `Select: ${name}`)} /></label>}
        <button type="button" onClick={() => setOpen(p.id)} className="flex min-w-0 flex-1 gap-3 rounded-lg text-start"><Thumb p={p} />
          <span className="min-w-0 flex-1"><span dir="auto" className="line-clamp-2 break-words font-medium">{p.text.trim() || <span className="text-ink-faint">{t("بلا نص", "No text")}</span>}</span>
            <span className="mt-1 flex flex-wrap items-center gap-x-3 text-sm text-ink-soft"><span className="inline-flex min-w-0 max-w-full items-center gap-1.5 text-royal-600"><PlatformIcon platform={p.platform} className="size-4 shrink-0" /><span>{pick(platformL[p.platform])}</span><span className="truncate text-ink">{p.accountName}</span></span>{p.publishedAt && <time dateTime={p.publishedAt} className="num">{date(p.publishedAt)}</time>}{p.kind && <span>{pick(postKindL[p.kind])}</span>}{p.commentsCount !== null && <span className="num">{t(`${n(p.commentsCount)} تعليق`, `${n(p.commentsCount)} comments`)}</span>}</span>
            <span className="mt-1.5 flex flex-wrap gap-1.5"><StateTag p={p} />{p.templateLevel === "post" ? <Tag tone="blue">{t("قالب خاص", "Own template")}</Tag> : p.templateLevel === "account" ? <Tag>{t("قالب الحساب", "Account template")}</Tag> : <Tag>{t("القالب العام", "General template")}</Tag>}</span></span>
        </button></li>; })}</ul>}
    {rows.length > limit ? <Button className="mt-5 w-full" onClick={() => setLimit(limit + SHOW)}>{t("عرض المزيد", "Show more")}</Button> : older.length > 0 && <Button className="mt-5 w-full" busy={syncBusy === "older"} disabled={sync.busy} onClick={() => load(older)}>{t("جلب منشورات أقدم", "Read older posts")}</Button>}
    <p className="mt-8 border-t border-line pt-5 text-sm leading-6 text-ink-soft">{t("تيك توك: غير متصل بعد. إدارة تعليقاته رسمياً تحتاج موافقة TikTok على طلب «Accounts API» باسم نشاطك، وبعدها تظهر فيديوهاته هنا.", "TikTok is not connected yet. Managing its comments officially needs TikTok's approval of an Accounts API application in your business's name. Its videos will appear here after that.")}</p>

    {open && <PostPanel key={open} id={open} posts={d.posts} onClose={() => setOpen(null)} onSaved={saved} />}
    {bulk && <BulkDialog ids={chosen} onClose={() => setBulk(false)} onSaved={saved} />}
    {defaults && <DefaultsDialog d={d} onClose={() => setDefaults(false)} onSaved={saved} />}
    {reset && <Confirm title={t(`إعادة ${n(chosen.length)} من المنشورات إلى إعدادات الحساب؟`, `Return ${n(chosen.length)} posts to the account's settings?`)} danger yes={t("حذف الإعدادات الخاصة", "Delete own settings")} onClose={() => setReset(false)} onYes={async () => { await inParts(chosen, (ids) => api(`${base}/posts`, { method: "PATCH", body: { ids, reset: true } })); saved(); }}>{t("يُحذف قالب كل منشور محدد وإعداداته وعداد ردوده، ويعود للعمل حسب إعدادات حسابه. لا يمكن التراجع عن ذلك.", "Each selected post loses its template, settings and reply count, and works by its account's settings again. This cannot be undone.")}</Confirm>}
  </>}</Load>;
}

async function inParts(ids: string[], f: (part: string[]) => Promise<unknown>) { for (let i = 0; i < ids.length; i += 400) await f(ids.slice(i, i + 400)); }
const saveMany = (base: string, ids: string[], settings: Partial<PostSettings>) => inParts(ids, (part) => api(`${base}/posts`, { method: "PATCH", body: { ids: part, settings } }));

function TemplateBox({ value, onChange, label, hint, error, disabled }: { value: string; onChange: (v: string) => void; label: string; hint?: string; error?: string | false; disabled?: boolean }) {
  const { t } = useI18n(), ref = useRef<HTMLTextAreaElement>(null);
  const names = { customer_name: t("اسم الزبون", "Customer's name"), vehicle_name: t("اسم السيارة", "Vehicle name"), price: t("السعر", "Price"), listing_url: t("رابط الإعلان", "Listing link") };
  const insert = (x: string) => { const el = ref.current, at = el?.selectionStart ?? value.length, end = el?.selectionEnd ?? at, next = value.slice(0, at) + x + value.slice(end); if (next.length > 500) return; onChange(next); requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(at + x.length, at + x.length); }); };
  return <div><Field label={label} hint={hint} error={error}>{(p) => <textarea {...p} ref={ref} dir="auto" disabled={disabled} className="control" rows={4} maxLength={500} value={value} onChange={(e) => onChange(e.target.value)} />}</Field>
    {!disabled && <div className="mt-2 flex flex-wrap items-center gap-1.5"><span className="text-sm text-ink-soft">{t("أضف:", "Insert:")}</span>{POST_PLACEHOLDERS.map((x) => <button key={x} type="button" title={names[x]} onClick={() => insert(`{${x}}`)} className="rounded-md bg-royal-50 px-2 text-sm leading-7 text-royal-700 hover:bg-royal-100">{names[x]} <bdi dir="ltr" className="text-xs">{`{${x}}`}</bdi></button>)}<span className="num ms-auto text-sm text-ink-soft">{value.length}/500</span></div>}</div>;
}

function Kinds({ value, onChange, disabled }: { value: PostIntent[]; onChange: (v: PostIntent[]) => void; disabled?: boolean }) {
  const { t, pick } = useI18n();
  return <fieldset disabled={disabled}><legend className="text-sm font-medium">{t("أنواع التعليقات التي نرد عليها", "Comments we answer")}</legend><p className="mb-1 text-sm leading-6 text-ink-soft">{t("الأنواع الأخرى تنتظر مراجعتك. الشكاوى والكلام المسيء لا يُرد عليها تلقائياً أبداً.", "Other kinds wait for you. Complaints and insults are never answered automatically.")}</p>
    <div className="grid gap-x-6 sm:grid-cols-2">{POST_INTENTS.map((i) => <label key={i} className="flex items-center gap-2 py-1.5"><input type="checkbox" className="size-4 accent-royal-600" checked={value.includes(i)} onChange={(e) => onChange(e.target.checked ? [...value, i] : value.filter((x) => x !== i))} />{i === "unknown" ? t("أي تعليق آخر غير واضح", "Any other, unclear comment") : pick(intentL[i])}</label>)}</div></fieldset>;
}

type Limit = { on: boolean; text: string };
const limitOf = (l: Limit) => (l.on ? Math.round(Number(l.text)) : null);
function LimitBox({ value, onChange, disabled, error }: { value: Limit; onChange: (v: Limit) => void; disabled?: boolean; error?: boolean }) {
  const { t } = useI18n();
  return <div className="space-y-3"><Switch disabled={disabled} checked={value.on} onChange={(on) => onChange({ on, text: value.text || "50" })} label={t("حد أقصى للردود التلقائية", "Limit automatic replies")} hint={t("بعد الوصول إليه تنتظر الردود موافقتك.", "Once reached, replies wait for you.")} />
    {value.on && <Field className="max-w-40" label={t("عدد الردود", "Number of replies")} error={error && t("اكتب رقماً من 1 فأكثر.", "Enter 1 or more.")}>{(p) => <input {...p} type="number" min={1} max={100000} disabled={disabled} className="control" value={value.text} onChange={(e) => onChange({ on: true, text: e.target.value })} />}</Field>}</div>;
}

interface Detail {
  post: Pick<PostRow, "id" | "text" | "permalink" | "hasImage" | "kind" | "publishedAt" | "commentsCount" | "platform" | "accountName">; account: { automationEnabled: boolean; mode: Mode };
  settings: PostSettings; own: boolean; replyCount: number; published: number; inherited: { level: "account" | "general"; text: string }; listing: ListingFacts | null;
}
function PostPanel({ id, posts, onClose, onSaved }: { id: string; posts: PostRow[]; onClose: () => void; onSaved: () => void }) {
  const { t } = useI18n(), { base } = useSession(), q = useApi<Detail>(`${base}/posts/${id}`), [version, setVersion] = useState(0);
  return <Dialog side title={t("المنشور وردوده", "Post and replies")} onClose={onClose}><Load q={q}>{(d) => <PostForm key={version} d={d} posts={posts} onSaved={async () => { await q.reload(true); setVersion((v) => v + 1); onSaved(); }} />}</Load></Dialog>;
}

function PostForm({ d, posts, onSaved }: { d: Detail; posts: PostRow[]; onSaved: () => void }) {
  const { t, pick, n, date } = useI18n(), { base, can } = useSession(), off = !can("tenant_admin"), a = useAction(), [s, setS] = useState(d.settings), [limit, setLimit] = useState<Limit>({ on: d.settings.maxReplies !== null, text: String(d.settings.maxReplies ?? "") }), [price, setPrice] = useState(d.settings.price === null ? "" : String(d.settings.price)), [bad, setBad] = useState<string[]>([]), [copy, setCopy] = useState(false);
  const now: PostSettings = { ...s, maxReplies: limitOf(limit), price: price.trim() ? Number(price) : null }, dirty = JSON.stringify(now) !== JSON.stringify(d.settings), up = (x: Partial<PostSettings>) => setS((o) => ({ ...o, ...x })), has = (k: string) => bad.some((b) => b.startsWith(`settings.${k}`) || b === k);
  // A wrong union member reports no field, so the obvious mistakes are named here.
  const check = () => [...(limit.on && !(now.maxReplies! >= 1) ? ["maxReplies"] : []), ...(now.price !== null && !(now.price > 0) ? ["price"] : []), ...(s.listingUrl && !/^https:\/\/[^\s/]+\.[^\s]+$/.test(s.listingUrl) ? ["listingUrl"] : []), ...([...s.template.matchAll(/\{([^}]*)\}/g)].some((m) => !(PLACEHOLDERS as readonly string[]).includes(m[1]!)) ? ["template"] : [])];
  const save = () => a.run(async () => { const wrong = check(); setBad(wrong); if (wrong.length) throw new ApiError("invalid_input", 400, wrong); await saveMany(base, [d.post.id], now); }, t("حُفظت إعدادات هذا المنشور.", "This post's settings are saved.")).then((ok) => ok && onSaved());
  const state = s.enabled === null ? "account" : s.enabled ? "on" : "off";
  return <div className="space-y-7">
    <div className="flex gap-4"><Thumb p={d.post} className="size-24" /><div className="min-w-0 flex-1 text-sm text-ink-soft"><p className="flex items-center gap-1.5 text-royal-600"><PlatformIcon platform={d.post.platform} className="size-4 shrink-0" />{pick(platformL[d.post.platform])}<span className="truncate text-ink">{d.post.accountName}</span></p><p className="num">{d.post.publishedAt && date(d.post.publishedAt)}</p><p className="num">{d.post.commentsCount !== null && t(`${n(d.post.commentsCount)} تعليق`, `${n(d.post.commentsCount)} comments`)}</p>{d.post.permalink && <a href={d.post.permalink} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 font-medium text-royal-700 underline-offset-4 hover:underline"><ExternalLink className="size-4" aria-hidden />{t("افتح المنشور", "Open the post")}</a>}</div></div>
    <p dir="auto" className="max-h-40 overflow-y-auto whitespace-pre-wrap break-words">{d.post.text || <span className="text-ink-faint">{t("بلا نص", "No text")}</span>}</p>

    <TemplateBox disabled={off} label={t("قالب الرد على التعليقات", "Reply template for comments")} value={s.template} onChange={(template) => up({ template })} error={has("template") && t("استخدم الرموز المذكورة فقط.", "Use only the listed placeholders.")}
      hint={s.template.trim() ? t("هذا القالب خاص بهذا المنشور. إذا لم يعطنا الموقع اسم الزبون نحذف الرمز من الرد، وإذا نقصت معلومة أخرى ينتظر الرد مراجعتك.", "This template belongs to this post only. If the customer's name is not available, it is left out; if another fact is missing, the reply waits for you.") : d.inherited.level === "account" ? t(`فارغ، فيُستخدم قالب الحساب: ${d.inherited.text}`, `Empty, so the account's template is used: ${d.inherited.text}`) : t("فارغ، ولا يوجد قالب للحساب، فتُستخدم الردود الجاهزة العامة حسب نوع السؤال.", "Empty, and the account has no template, so the general ready-made replies are used.")} />

    <fieldset disabled={off}><legend className="mb-2 text-sm font-medium">{t("الرد التلقائي على هذا المنشور", "Automatic replies on this post")}</legend><div className="grid gap-2 sm:grid-cols-3">{([["on", t("يعمل", "On"), t("يرد على الأنواع المختارة أدناه.", "Answers the kinds chosen below.")], ["off", t("متوقف", "Off"), t("كل رد ينتظر موافقتك.", "Every reply waits for you.")], ["account", t("يتبع الحساب", "Follows the account"), d.account.mode === "manual" ? t("الحساب الآن على الوضع اليدوي.", "The account is in manual mode now.") : t("حسب إعدادات الحساب.", "As the account is set.")]] as const).map(([k, l, h]) => <label key={k} className={clsx("cursor-pointer rounded-lg border-2 p-3 has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-royal-600", state === k ? "border-royal-600 bg-royal-50" : "border-line")}><input type="radio" className="sr-only" name="post-state" checked={state === k} onChange={() => up({ enabled: k === "account" ? null : k === "on" })} /><span className="font-semibold">{l}</span><span className="block text-sm leading-6 text-ink-soft">{h}</span></label>)}</div>
      {s.enabled && !d.account.automationEnabled && <p className="mt-2 text-sm text-wait-ink">{t("الرد التلقائي متوقف للحساب كله، فلن يُنشر شيء هنا حتى تشغله من إعدادات الحساب.", "Automatic replies are off for the whole account, so nothing is published here until you switch it on in the account settings.")}</p>}</fieldset>
    {s.enabled && <Kinds disabled={off} value={s.intents} onChange={(intents) => up({ intents })} />}
    <div className="space-y-5 border-t border-line pt-6">
      <Switch disabled={off} checked={s.requireApproval} onChange={(v) => up({ requireApproval: v })} label={t("الردود بموافقة المسؤول", "Replies need approval")} hint={t("نجهز الرد ولا ننشره قبل أن توافق عليه.", "The reply is prepared but not published before you approve it.")} />
      <Switch disabled={off} checked={s.useKeywords} onChange={(v) => up({ useKeywords: v })} label={t("قواعد الكلمات المفتاحية", "Keyword rules")} hint={t("إذا انطبقت قاعدة من صفحة «القواعد» يُستخدم ردها بدل القالب.", "When a rule from the Rules page matches, its reply is used instead of the template.")} />
      <Switch disabled={off} checked={s.useAi} onChange={(v) => up({ useAi: v })} label={t("الذكاء الاصطناعي", "AI")} hint={t("يُستخدم للتعليقات التي لا نعرف نوعها، إذا كان مشغلاً لنشاطك.", "Used for comments whose kind is not recognised, when AI is on for your business.")} />
      <LimitBox disabled={off} value={limit} onChange={setLimit} error={has("maxReplies")} />
      {limit.on && d.replyCount > 0 && <div className="flex flex-wrap items-center gap-3 text-sm"><span className="num">{t(`استُخدم ${n(d.replyCount)} من الحد`, `${n(d.replyCount)} used`)}</span>{!off && <Button small busy={a.busy} onClick={() => a.run(() => api(`${base}/posts`, { method: "PATCH", body: { ids: [d.post.id], settings: { maxReplies: d.settings.maxReplies }, resetCount: true } }), t("بدأ العد من جديد.", "Counting starts again.")).then((ok) => ok && onSaved())}>{t("ابدأ العد من جديد", "Start counting again")}</Button>}</div>}
    </div>
    <fieldset disabled={off} className="space-y-4 border-t border-line pt-6"><legend className="sr-only">{t("بيانات السيارة", "Vehicle facts")}</legend><div><h3>{t("بيانات السيارة في هذا المنشور", "The vehicle in this post")}</h3><p className="text-sm leading-6 text-ink-soft">{d.listing ? t(`مرتبط بإعلان «${d.listing.title}»، وبياناته هي المستخدمة.`, `Linked to the listing “${d.listing.title}”, whose facts are used.`) : t("اكتبها إذا استخدمت رموز السيارة أو السعر أو الرابط في القالب.", "Fill these in if the template uses the vehicle, price or link.")}</p></div>
      {!d.listing && <><div className="grid gap-4 sm:grid-cols-2"><Field label={t("اسم السيارة", "Vehicle name")}>{(p) => <input {...p} dir="auto" maxLength={160} className="control" value={s.vehicleName} onChange={(e) => up({ vehicleName: e.target.value })} />}</Field><Field label={t("السعر", "Price")} error={has("price") && t("اكتب رقماً أكبر من صفر.", "Enter a number above zero.")}>{(p) => <input {...p} type="number" min={0} step="any" dir="ltr" className="control" value={price} onChange={(e) => setPrice(e.target.value)} />}</Field></div>
        <Field label={t("رابط الإعلان", "Listing link")} error={has("listingUrl") && t("رابط كامل يبدأ بـ https://", "A full link starting with https://")}>{(p) => <input {...p} dir="ltr" maxLength={300} className="control" placeholder="https://" value={s.listingUrl} onChange={(e) => up({ listingUrl: e.target.value.trim() })} />}</Field></>}</fieldset>
    {!off && <div className="sticky bottom-0 -mx-5 flex flex-wrap gap-2 border-t border-line bg-white px-5 py-3"><Button kind="primary" disabled={!dirty} busy={a.busy} onClick={save}>{t("حفظ إعدادات المنشور", "Save post settings")}</Button><Button disabled={dirty} title={dirty ? t("احفظ التغييرات أولاً", "Save your changes first") : undefined} onClick={() => setCopy(true)}><Copy className="size-4" aria-hidden />{t("نسخ إلى منشورات أخرى", "Copy to other posts")}</Button></div>}
    {can("moderator") && <PostTester post={d.post.id} disabled={dirty} />}
    <p className="num text-sm text-ink-soft">{t(`نُشر على هذا المنشور ${n(d.published)} رد من هنا.`, `${n(d.published)} replies on this post were published from here.`)}</p>
    {copy && <CopyDialog from={d.post.id} posts={posts} onClose={() => setCopy(false)} onSaved={onSaved} />}
  </div>;
}

function CopyDialog({ from, posts, onClose, onSaved }: { from: string; posts: PostRow[]; onClose: () => void; onSaved: () => void }) {
  const { t, n, date } = useI18n(), { base } = useSession(), a = useAction(), [q, setQ] = useState(""), [to, setTo] = useState<Set<string>>(new Set()), word = normalizeText(q), list = posts.filter((p) => p.id !== from && (!word || normalizeText(`${p.text} ${p.accountName}`).includes(word)));
  return <Dialog title={t("نسخ إعدادات الرد", "Copy reply settings")} onClose={onClose}>
    <p className="mb-4 text-sm leading-6 text-ink-soft">{t("يُنسخ القالب وكل إعدادات الرد، ومنها حالة التشغيل، وتحل محل إعدادات المنشورات المختارة. بيانات السيارة لا تُنسخ لأنها تخص هذا المنشور وحده.", "The template and all reply settings, including whether it is on, replace those of the chosen posts. Vehicle facts are not copied: they belong to this post only.")}</p>
    <input type="search" className="control" value={q} onChange={(e) => setQ(e.target.value)} aria-label={t("ابحث عن منشور", "Search for a post")} placeholder={t("ابحث عن منشور", "Search for a post")} />
    <ul className="my-3 max-h-72 overflow-y-auto">{list.slice(0, 100).map((p) => <li key={p.id}><label className="flex cursor-pointer items-center gap-3 border-b border-line py-2"><input type="checkbox" className="size-5 shrink-0 accent-royal-600" checked={to.has(p.id)} onChange={() => setTo((s) => { const x = new Set(s); if (!x.delete(p.id)) x.add(p.id); return x; })} /><Thumb p={p} className="size-11" /><span className="min-w-0"><span dir="auto" className="block truncate">{p.text.trim() || t("بلا نص", "No text")}</span><span className="num block truncate text-sm text-ink-soft">{p.accountName}{p.publishedAt && ` (${date(p.publishedAt)})`}</span></span></label></li>)}</ul>
    {!list.length && <p className="mb-3 text-ink-soft">{t("لا يوجد منشور آخر مطابق.", "No other post matches.")}</p>}
    <Button kind="primary" disabled={!to.size} busy={a.busy} onClick={() => a.run(() => inParts([...to], (part) => api(`${base}/posts/copy`, { method: "POST", body: { from, to: part } })), t(`نُسخت الإعدادات إلى ${n(to.size)} من المنشورات.`, `Settings copied to ${n(to.size)} posts.`)).then((ok) => { if (ok) { onSaved(); onClose(); } })}>{to.size ? t(`نسخ إلى ${n(to.size)} من المنشورات`, `Copy to ${n(to.size)} posts`) : t("اختر منشوراً", "Choose a post")}</Button>
  </Dialog>;
}

/** Each part is sent only when it is ticked, so posts keep whatever the person did not choose to change. */
function BulkDialog({ ids, onClose, onSaved }: { ids: string[]; onClose: () => void; onSaved: () => void }) {
  const { t, n } = useI18n(), { base } = useSession(), a = useAction();
  const [on, setOn] = useState({ template: true, enabled: false, intents: false, options: false, limit: false }), [template, setTemplate] = useState(""), [enabled, setEnabled] = useState("on"), [intents, setIntents] = useState<PostIntent[]>(["price_inquiry", "availability_inquiry", "location_inquiry", "phone_number_request", "vehicle_details", "app_download"]), [o, setO] = useState({ requireApproval: false, useKeywords: true, useAi: true }), [limit, setLimit] = useState<Limit>({ on: false, text: "" });
  const badLimit = on.limit && limit.on && !(limitOf(limit)! >= 1), ready = Object.values(on).some(Boolean) && !(on.template && !template.trim()) && !badLimit;
  const part = (k: keyof typeof on, label: string, children: React.ReactNode) => <section className="border-t border-line py-4 first:border-t-0 first:pt-0"><label className="flex cursor-pointer items-center gap-3 font-medium"><input type="checkbox" className="size-5 accent-royal-600" checked={on[k]} onChange={(e) => setOn({ ...on, [k]: e.target.checked })} />{label}</label>{on[k] && <div className="mt-3 space-y-4 ps-8">{children}</div>}</section>;
  const settings: Partial<PostSettings> = { ...(on.template && { template }), ...(on.enabled && { enabled: enabled === "account" ? null : enabled === "on" }), ...(on.intents && { intents }), ...(on.options && o), ...(on.limit && { maxReplies: limitOf(limit) }) };
  return <Dialog title={t(`إعداد ${n(ids.length)} من المنشورات`, `Set up ${n(ids.length)} posts`)} onClose={onClose}>
    <p className="mb-4 text-sm leading-6 text-ink-soft">{t("يتغير ما تختاره فقط. ويمكنك تخصيص أي منشور وحده بعد ذلك.", "Only what you tick changes. You can still adjust any post on its own later.")}</p>
    {part("template", t("قالب رد موحد", "One reply template"), <TemplateBox label={t("قالب الرد على التعليقات", "Reply template for comments")} value={template} onChange={setTemplate} hint={t("اسم السيارة وسعرها ورابطها تؤخذ من كل منشور على حدة.", "The vehicle, price and link come from each post separately.")} />)}
    {part("enabled", t("حالة الرد التلقائي", "Automatic replies"), <select aria-label={t("حالة الرد التلقائي", "Automatic replies")} className="control" value={enabled} onChange={(e) => setEnabled(e.target.value)}><option value="on">{t("يعمل", "On")}</option><option value="off">{t("متوقف", "Off")}</option><option value="account">{t("يتبع الحساب", "Follows the account")}</option></select>)}
    {part("intents", t("أنواع التعليقات", "Kinds of comments"), <Kinds value={intents} onChange={setIntents} />)}
    {part("options", t("الموافقة والقواعد والذكاء الاصطناعي", "Approval, rules and AI"), <><Switch checked={o.requireApproval} onChange={(v) => setO({ ...o, requireApproval: v })} label={t("الردود بموافقة المسؤول", "Replies need approval")} /><Switch checked={o.useKeywords} onChange={(v) => setO({ ...o, useKeywords: v })} label={t("قواعد الكلمات المفتاحية", "Keyword rules")} /><Switch checked={o.useAi} onChange={(v) => setO({ ...o, useAi: v })} label={t("الذكاء الاصطناعي", "AI")} /></>)}
    {part("limit", t("الحد الأقصى للردود على كل منشور", "Reply limit for each post"), <LimitBox value={limit} onChange={setLimit} error={badLimit} />)}
    <Button className="mt-2" kind="primary" disabled={!ready} busy={a.busy} onClick={() => a.run(() => saveMany(base, ids, settings), t(`طُبّق على ${n(ids.length)} من المنشورات.`, `Applied to ${n(ids.length)} posts.`)).then((ok) => { if (ok) { onSaved(); onClose(); } })}>{t(`تطبيق على ${n(ids.length)} من المنشورات`, `Apply to ${n(ids.length)} posts`)}</Button>
  </Dialog>;
}

function DefaultsDialog({ d, onClose, onSaved }: { d: Data; onClose: () => void; onSaved: () => void }) {
  const { t, pick } = useI18n(), { base, can } = useSession(), off = !can("tenant_admin"), a = useAction(), [texts, setTexts] = useState<Record<string, string>>(Object.fromEntries(d.accounts.map((x) => [x.id, x.replyTemplate]))), [general, setGeneral] = useState(d.generalReply);
  const changed = d.accounts.filter((x) => texts[x.id] !== x.replyTemplate);
  const save = () => a.run(async () => { for (const x of changed) await api(`${base}/accounts/${x.id}`, { method: "PATCH", body: { replyTemplate: texts[x.id] } }); if (general !== d.generalReply) await api(`${base}/settings`, { method: "PATCH", body: { prompt: { generalReply: general } } }); }, t("حُفظت القوالب.", "Templates saved.")).then((ok) => { onSaved(); if (ok) onClose(); });
  return <Dialog side title={t("القوالب الافتراضية", "Default templates")} onClose={onClose}><div className="space-y-7">
    <p className="text-ink-soft">{t("نستخدم قالب المنشور أولاً. إذا لم يوجد فقالب حسابه، ثم الردود الجاهزة العامة.", "A post's own template comes first, then its account's, then the general replies.")}</p>
    {d.accounts.map((x) => <TemplateBox key={x.id} disabled={off} label={t(`قالب ${x.name} (${pick(platformL[x.platform])})`, `Template of ${x.name} (${pick(platformL[x.platform])})`)} value={texts[x.id]!} onChange={(v) => setTexts({ ...texts, [x.id]: v })} />)}
    <div className="border-t border-line pt-6"><TemplateBox disabled={off} label={t("القالب العام", "General template")} hint={t("لكل الحسابات، عندما لا يوجد رد جاهز مناسب للسؤال. تُعدَّل الردود الجاهزة حسب النوع من صفحة الذكاء الاصطناعي.", "For all accounts, when no ready-made reply fits the question. Ready-made replies by kind are edited on the AI settings page.")} value={general} onChange={setGeneral} /></div>
    {!off && <Button kind="primary" disabled={!changed.length && general === d.generalReply} busy={a.busy} onClick={save}>{t("حفظ القوالب", "Save templates")}</Button>}
  </div></Dialog>;
}

type LogRow = Json<Pick<CommentDoc, "platform" | "commentText" | "approvalStatus" | "processingStatus" | "decisionSource" | "receivedAt" | "repliedAt">> & { id: string; accountName: string; post: string; postText: string; postKnown: boolean; reply: string | null; published: boolean };
function ReplyLog() {
  const { t, pick, time } = useI18n(), { base } = useSession(), shown = useShown(), q = useApi<{ rows: LogRow[] }>(`${base}/posts/log`, 20000), [open, setOpen] = useState<LogRow | null>(null);
  return <><Load q={q}>{(d) => !d.rows.length ? <Empty title={t("لم يصل أي تعليق بعد", "No comments yet")}>{t("عندما يصل تعليق سترى هنا على أي منشور كان، وما الرد، ومن وافق عليه.", "When a comment arrives, you will see its post, the reply and how it was approved.")}</Empty> : <><p className="mb-2 text-sm text-ink-soft">{t("آخر 100 تعليق.", "The latest 100 comments.")}</p><ul>{d.rows.map((r) => <li key={r.id} className="border-b border-line py-5">
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft"><span className="inline-flex min-w-0 items-center gap-1.5 text-royal-600"><PlatformIcon platform={r.platform} className="size-4 shrink-0" /><span className="truncate text-ink">{r.accountName}</span></span><time dateTime={r.receivedAt} className="num">{time(r.receivedAt)}</time></div>
    <p dir="auto" className="mt-1 truncate text-sm text-ink-soft">{t("على منشور: ", "On the post: ")}{r.postText || (r.postKnown ? t("بلا نص", "no text") : t("لم يُقرأ بعد", "not read yet"))}</p>
    <p dir="auto" className="mt-1.5 whitespace-pre-wrap break-words text-lg leading-8">{r.commentText || <span className="text-ink-faint">{t("حُذف نص التعليق", "The comment text was removed")}</span>}</p>
    {r.reply && <div className="thread-reply mt-3"><p dir="auto" className={clsx("w-fit max-w-full whitespace-pre-wrap break-words rounded-xl px-4 py-2.5", r.published ? "bg-royal-600 text-white" : "border border-dashed border-royal-400")}>{shown(r.reply)}</p></div>}
    <div className="mt-3 flex flex-wrap items-center gap-1.5"><Tag tone={r.published ? "ok" : r.processingStatus === "failed" ? "bad" : r.processingStatus === "awaiting_review" ? "wait" : "plain"}>{pick(processingL[r.processingStatus])}</Tag>{r.approvalStatus === "auto_approved" ? <Tag tone="blue">{t("تلقائي", "Automatic")}</Tag> : r.approvalStatus === "approved" ? <Tag tone="blue">{t("بعد موافقة المسؤول", "After approval")}</Tag> : r.approvalStatus !== "none" && <Tag>{pick(approvalL[r.approvalStatus])}</Tag>}{r.decisionSource !== "none" && <Tag>{pick(sourceL[r.decisionSource])}</Tag>}
      <button type="button" onClick={() => setOpen(r)} className={btn("quiet", true)}>{t("التفاصيل والسجل", "Details and history")}</button></div>
  </li>)}</ul></>}</Load>
    {open && <CommentPanel id={open.id} name={open.accountName} onClose={() => setOpen(null)} onChanged={() => void q.reload(true)} />}</>;
}
