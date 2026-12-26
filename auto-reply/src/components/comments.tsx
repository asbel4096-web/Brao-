"use client";
import clsx from "clsx";
import { ExternalLink, Search, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { INTENTS, PLATFORMS, type Account, type CommentDoc, type ListingFacts, type ProcessingStatus } from "@/types";
import { NAME_TOKEN } from "@/lib/automation/placeholders";
import { approvalL, errorClassL, intentL, platformL, processingL, reasonL, actionL, sourceL } from "@/lib/i18n/labels";
import { useI18n } from "@/lib/i18n/client";
import { api, type Json, useApi } from "@/lib/ui/api";
import { useSession } from "./session";
import { Button, btn, Dialog, Empty, Field, Load, Notice, PlatformIcon, Tag, useAction, useErrorText, useToast } from "./ui";

export type CommentRow = Json<Omit<CommentDoc, "searchTokens" | "authorKey">> & { id: string; accountName: string };
type Page = { comments: CommentRow[]; next: string | null };
const tone = (s: ProcessingStatus) => ({ published: "ok", awaiting_review: "wait", ready: "blue", publishing: "blue", received: "blue", failed: "bad", simulated: "plain", skipped: "plain", removed: "plain" } as const)[s];
const MAX = 500;
/** The name itself is added only while sending. */
export const useShown = () => { const { t } = useI18n(); return (s: string | null) => s?.split(NAME_TOKEN).join(t("[اسم الزبون]", "[customer's name]")) ?? null; };

/** What goes to the person's inbox, and whether it arrived. */
export function PrivateNote({ text, status }: { text: string; status: CommentDoc["privateStatus"] }) {
  const { t } = useI18n();
  return <div className="mt-3 text-sm"><p className={status === "failed" || status === "unsure" ? "text-bad-ink" : "text-ink-soft"}>{status === "sent" ? t("وصلته رسالة خاصة:", "Sent as a private message:") : status === "failed" ? t("لم تُرسل الرسالة الخاصة:", "The private message was not sent:") : status === "unsure" ? t("لم تؤكد ميتا وصول الرسالة الخاصة:", "Meta did not confirm the private message:") : t("رسالة خاصة:", "Private message:")}</p><p dir="auto" className="mt-1 whitespace-pre-wrap break-words">{text}</p></div>;
}

/** A comment with its answer hanging from it, the way it looks on the post. */
export function Thread({ c, onOpen, children }: { c: CommentRow; onOpen?: () => void; children?: React.ReactNode }) {
  const { t, time, pick } = useI18n(), shown = useShown();
  const reply = shown(c.publishedReply ?? c.suggestedReply);
  return (
    <article className="border-b border-line py-5 last:border-b-0">
      <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-soft">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-royal-600"><PlatformIcon platform={c.platform} className="size-4 shrink-0" /><span className="sr-only">{pick(platformL[c.platform])}</span><span className="truncate text-ink">{c.accountName}</span></span>
        <time dateTime={c.receivedAt} className="num">{time(c.receivedAt)}</time>
        <span className="ms-auto flex flex-wrap gap-1.5">{c.processingStatus !== "received" && <Tag>{pick(intentL[c.intent])}</Tag>}<Tag tone={c.approvalStatus === "rejected" ? "plain" : tone(c.processingStatus)}>{pick(c.approvalStatus === "rejected" ? approvalL.rejected : processingL[c.processingStatus])}</Tag></span>
      </div>
      <p dir="auto" className="whitespace-pre-wrap break-words text-lg leading-8">{c.commentText || <span className="text-ink-faint">{t("حُذف نص التعليق", "The comment text was removed")}</span>}</p>
      {children ?? (reply && <div className="thread-reply mt-3"><p dir="auto" className={clsx("w-fit max-w-full whitespace-pre-wrap break-words rounded-xl px-4 py-2.5", c.publishedReply ? "bg-royal-600 text-white" : "border border-dashed border-royal-400 text-ink")}>{reply}</p></div>)}
      {c.privateReply && <PrivateNote text={shown(c.privateReply)!} status={c.privateStatus ?? null} />}
      {onOpen && <button type="button" onClick={onOpen} className="mt-1 rounded py-1.5 text-sm font-medium text-royal-700 underline-offset-4 hover:underline">{t("التفاصيل والسجل", "Details and history")}</button>}
    </article>
  );
}

/** Read the suggestion, change it if needed, then publish or reject. */
export function Review({ c, onDone }: { c: CommentRow; onDone: () => void }) {
  const { t, pick } = useI18n(), { base, can, overview } = useSession(), a = useAction(), r = useAction();
  const [text, setText] = useState(c.suggestedReply ?? "");
  const edited = text.trim() !== (c.suggestedReply ?? "").trim();
  const send = (body: object, done: string, x: typeof a) => x.run(() => api(`${base}/comments/${c.id}`, { method: "POST", body }), done).then((ok) => ok && onDone());
  const reasons = c.reasons.length > 0 && <p className="mb-2 text-sm text-wait-ink">{t("ينتظر لأن: ", "Waiting because: ")}{c.reasons.map((x) => pick(reasonL(x))).join(t("، ", ", "))}</p>;
  if (!can("moderator")) return <div className="thread-reply mt-3">{reasons}<p dir="auto">{c.suggestedReply}</p></div>;
  const approved = overview?.publishing === false ? t("وافقت. وضع التجربة يعمل، فلم يُنشر الرد.", "Approved. Test mode is on, so it was not published.") : t("وافقت، والرد في طريقه للنشر.", "Approved. The reply is on its way.");
  return (
    <div className="thread-reply mt-3">
      {reasons}
      <label className="sr-only" htmlFor={`r-${c.id}`}>{t("الرد", "Reply")}</label>
      <textarea id={`r-${c.id}`} dir="auto" className="control" rows={3} maxLength={MAX} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("اكتب الرد هنا", "Write the reply here")} />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button kind="primary" busy={a.busy} disabled={!text.trim() || r.busy} onClick={() => send({ action: "approve", ...(edited && { reply: text }) }, approved, a)}>{edited && c.suggestedReply ? t("نشر الرد المعدل", "Publish edited reply") : t("نشر الرد", "Publish reply")}</Button>
        <Button busy={r.busy} disabled={a.busy} onClick={() => send({ action: "reject" }, t("رُفض الرد ولن يُنشر.", "Rejected. Nothing will be published."), r)}>{t("رفض", "Reject")}</Button>
        <span className="num ms-auto text-sm text-ink-soft">{text.length}/{MAX}</span>
      </div>
    </div>
  );
}

function Retry({ c, onDone, permalink }: { c: CommentRow; onDone: () => void; permalink?: string | null }) {
  const { t, pick } = useI18n(), { base, can } = useSession(), a = useAction(), r = useAction(), [checked, setChecked] = useState(false);
  const unknown = c.errorClass === "unknown";
  const send = (body: object, done: string, x: typeof a) => x.run(() => api(`${base}/comments/${c.id}`, { method: "POST", body }), done).then((ok) => ok && onDone());
  return <Notice tone="bad"><p>{pick(errorClassL[c.errorClass ?? ""] ?? errorClassL.internal!)}</p>
    {can("moderator") && <div className="mt-3 space-y-3">
      {unknown && permalink && <a href={permalink} target="_blank" rel="noopener noreferrer" className={btn("plain", true)}><ExternalLink className="size-4" aria-hidden />{t("افتح المنشور", "Open the post")}</a>}
      {unknown && <label className="flex items-start gap-2"><input type="checkbox" className="mt-1.5 size-4" checked={checked} onChange={(e) => setChecked(e.target.checked)} />{t("فتحت المنشور والرد غير موجود", "I opened the post and the reply is not there")}</label>}
      <div className="flex flex-wrap gap-2"><Button small busy={a.busy} disabled={unknown && !checked} onClick={() => send({ action: "retry", ...(unknown && { confirmed: true }) }, t("نحاول مرة أخرى.", "Trying again."), a)}>{t("حاول مرة أخرى", "Retry")}</Button><Button small busy={r.busy} onClick={() => send({ action: "reject" }, t("أُغلق بلا رد.", "Closed without a reply."), r)}>{t("إغلاق بلا رد", "Close without a reply")}</Button></div>
    </div>}
  </Notice>;
}

type Detail = { comment: CommentRow; post: { text: string; permalink: string | null; listingId: string | null } | null; listing: ListingFacts | null; canLinkListing: boolean; history: { action: string; at: string }[] };
export function CommentPanel({ id, name, onClose, onChanged }: { id: string; name: string; onClose: () => void; onChanged: () => void }) {
  const { t, pick, time, n } = useI18n(), { base, can } = useSession(), q = useApi<Detail>(`${base}/comments/${id}`), a = useAction(), [link, setLink] = useState("");
  const done = () => { void q.reload(); onChanged(); };
  return <Dialog side title={t("تفاصيل التعليق", "Comment details")} onClose={onClose}><Load q={q}>{(d) => {
    const c = { ...d.comment, accountName: name };
    const row = (k: string, v: React.ReactNode) => <div className="flex gap-4 border-b border-line py-2"><dt className="w-32 shrink-0 text-ink-soft">{k}</dt><dd className="min-w-0 break-words">{v}</dd></div>;
    const av = d.listing && { available: t("متوفرة", "Available"), reserved: t("محجوزة", "Reserved"), sold: t("مباعة", "Sold") }[d.listing.availability];
    return <div className="space-y-7">
      <Thread c={c}>{c.processingStatus === "awaiting_review" ? <Review key={c.updatedAt} c={c} onDone={done} /> : undefined}</Thread>
      {c.processingStatus === "failed" && <Retry c={c} permalink={d.post?.permalink} onDone={done} />}
      <section><h3 className="mb-1">{t("كيف قرأنا التعليق", "How it was read")}</h3><dl className="text-sm">
        {row(t("النوع", "Kind"), pick(intentL[c.intent]))}{row(t("الثقة", "Confidence"), <span className="num">{Math.round(c.confidence * 100)}%</span>)}{row(t("مصدر الرد", "Reply comes from"), pick(sourceL[c.decisionSource]))}{row(t("الموافقة", "Approval"), pick(approvalL[c.approvalStatus]))}
        {c.reasons.length > 0 && row(t("السبب", "Reason"), c.reasons.map((x) => pick(reasonL(x))).join(t("، ", ", ")))}{c.repliedAt && row(t("وقت الرد", "Replied"), time(c.repliedAt))}
      </dl></section>
      {d.post && <section><h3 className="mb-1">{t("المنشور", "The post")}</h3><p dir="auto" className="line-clamp-5 whitespace-pre-wrap text-sm text-ink-soft">{d.post.text || t("بلا نص", "No text")}</p>{d.post.permalink && <a href={d.post.permalink} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-sm font-medium text-royal-700 underline-offset-4 hover:underline"><ExternalLink className="size-4" aria-hidden />{t("افتح المنشور", "Open the post")}</a>}</section>}
      {d.canLinkListing && <section><h3 className="mb-1">{t("السيارة المعروضة في المنشور", "The car in this post")}</h3>
        {d.listing ? <p className="text-sm">{d.listing.title}{t("، ", ", ")}{d.listing.price ? <span className="num">{n(d.listing.price)} {t("د.ل", "LYD")}</span> : t("بلا سعر", "no price")}{t("، ", ", ")}{av}</p> : <p className="text-sm text-ink-soft">{t("لا نعرف أي سيارة يخص هذا المنشور، لذلك لا نذكر سعراً. أضف رابط الإعلان لتفعيل ردود السعر والتوفر.", "We do not know which car this post is about, so no price is given. Add the listing link to enable price and availability replies.")}</p>}
        {can("moderator") && <form className="mt-3 flex gap-2" onSubmit={(e) => { e.preventDefault(); void a.run(() => api(`${base}/comments/${id}`, { method: "POST", body: { action: "link_listing", listing: link } }), t("رُبط المنشور بالإعلان.", "The post is linked to the listing.")).then((ok) => { if (ok) { setLink(""); done(); } }); }}><input dir="ltr" aria-label={t("رابط الإعلان", "Listing link")} className="control" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://www.bratshocar.com/listings/…" /><Button type="submit" busy={a.busy} disabled={!link.trim()}>{t("ربط", "Link")}</Button></form>}
      </section>}
      {d.history.length > 0 && <section><h3 className="mb-1">{t("السجل", "History")}</h3><ol className="text-sm">{d.history.map((h, i) => <li key={i} className="flex justify-between gap-4 border-b border-line py-2"><span>{actionL[h.action] ? pick(actionL[h.action]!) : h.action}</span><time className="num text-ink-soft">{time(h.at)}</time></li>)}</ol></section>}
    </div>;
  }}</Load></Dialog>;
}

const EMPTY = { q: "", platform: "", accountId: "", intent: "", approvalStatus: "", processingStatus: "", from: "", to: "" };
type Filters = typeof EMPTY;

export function CommentList({ fixed = {}, review, empty }: { fixed?: Partial<Filters>; review?: boolean; empty: { title: string; text: string; action?: React.ReactNode } }) {
  const { t, pick } = useI18n(), { base, overview, refresh } = useSession(), toast = useToast(), errText = useErrorText();
  const [f, setF] = useState<Filters>(EMPTY), [typing, setTyping] = useState(""), [open, setOpen] = useState<{ id: string; name: string } | null>(null), [more, setMore] = useState<CommentRow[]>([]), [next, setNext] = useState<string | null | undefined>(), [busy, setBusy] = useState(false), [show, setShow] = useState(false);
  // Links such as "failed now" arrive with a filter in the address.
  useEffect(() => { const p = new URLSearchParams(location.search), given = Object.fromEntries(Object.keys(EMPTY).filter((k) => p.get(k)).map((k) => [k, p.get(k)!])); if (Object.keys(given).length) { setF((x) => ({ ...x, ...given })); setShow(true); } }, []);
  useEffect(() => { const id = setTimeout(() => setF((x) => (x.q === typing ? x : { ...x, q: typing })), 350); return () => clearTimeout(id); }, [typing]);
  const qs = useMemo(() => new URLSearchParams(Object.entries({ ...f, ...fixed }).filter(([, v]) => v) as [string, string][]).toString(), [f, fixed]);
  const q = useApi<Page>(`${base}/comments?${qs}`, 20000);
  useEffect(() => { setMore([]); setNext(undefined); }, [qs]);
  const cursor = next === undefined ? q.data?.next : next;
  const loadMore = async () => { setBusy(true); try { const p = await api<Page>(`${base}/comments?${qs}&before=${encodeURIComponent(cursor!)}`); setMore((m) => [...m, ...p.comments]); setNext(p.next); } catch (e) { toast(errText(e), true); } finally { setBusy(false); } };
  const changed = () => { setMore([]); setNext(undefined); void q.reload(true); refresh(); };
  const set = (k: keyof Filters) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setF((x) => ({ ...x, [k]: e.target.value }));
  const used = Object.values(f).filter(Boolean).length;
  const sel = (k: keyof Filters, label: string, options: [string, string][]) => fixed[k] ? null : <Field label={label}>{(p) => <select {...p} className="control" value={f[k]} onChange={set(k)}><option value="">{t("الكل", "All")}</option>{options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>}</Field>;

  return <>
    <search className="mb-2 block">
      <div className="flex gap-2">
        <div className="relative flex-1"><Search className="pointer-events-none absolute start-3 top-3 size-5 text-ink-soft" aria-hidden /><input type="search" className="control !ps-10" value={typing} onChange={(e) => setTyping(e.target.value)} aria-label={t("ابحث في نص التعليقات", "Search the comment text")} placeholder={t("ابحث بكلمة كاملة من التعليق", "Search for a whole word")} /></div>
        <Button aria-expanded={show} aria-controls="filters" onClick={() => setShow(!show)}><SlidersHorizontal className="size-4" aria-hidden />{t("تصفية", "Filters")}{used - (f.q ? 1 : 0) > 0 && <span className="num">({used - (f.q ? 1 : 0)})</span>}</Button>
      </div>
      <div id="filters" hidden={!show} className="mt-3 rounded-xl bg-[#f5f7fc] p-4"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sel("platform", t("المنصة", "Platform"), PLATFORMS.map((x) => [x, pick(platformL[x])]))}
        {sel("accountId", t("الحساب", "Account"), (overview?.accounts ?? []).map((a) => [a.id, `${a.name} (${pick(platformL[a.platform])})`]))}
        {sel("intent", t("نوع التعليق", "Kind"), INTENTS.map((x) => [x, pick(intentL[x])]))}
        {sel("approvalStatus", t("الموافقة", "Approval"), Object.entries(approvalL).map(([k, v]) => [k, pick(v)]))}
        {sel("processingStatus", t("الحالة", "Status"), Object.entries(processingL).map(([k, v]) => [k, pick(v)]))}
        <Field label={t("من تاريخ", "From")}>{(p) => <input {...p} type="date" className="control" max={f.to || undefined} value={f.from} onChange={set("from")} />}</Field>
        <Field label={t("إلى تاريخ", "To")}>{(p) => <input {...p} type="date" className="control" min={f.from || undefined} value={f.to} onChange={set("to")} />}</Field>
        <div className="flex items-end"><Button disabled={!used} onClick={() => { setF(EMPTY); setTyping(""); }}>{t("مسح التصفية", "Clear filters")}</Button></div>
      </div></div>
    </search>
    <Load q={q}>{(d) => {
      const rows = [...d.comments, ...more.filter((m) => !d.comments.some((x) => x.id === m.id))];
      if (!rows.length) return <div className="mt-6">{used ? <Empty title={t("لا توجد نتائج", "No results")}>{t("جرب كلمة أخرى أو امسح التصفية. البحث يكون بكلمات كاملة.", "Try another word or clear the filters. The search uses whole words.")}</Empty> : <Empty title={empty.title} action={empty.action}>{empty.text}</Empty>}</div>;
      return <>{rows.map((c) => <Thread key={c.id} c={c} onOpen={() => setOpen({ id: c.id, name: c.accountName })}>{review && c.processingStatus === "awaiting_review" ? <Review key={c.commentText} c={c} onDone={changed} /> : undefined}</Thread>)}{cursor && <Button className="mt-5 w-full" busy={busy} onClick={loadMore}>{t("عرض تعليقات أقدم", "Show older comments")}</Button>}</>;
    }}</Load>
    {open && <CommentPanel id={open.id} name={open.name} onClose={() => setOpen(null)} onChanged={changed} />}
  </>;
}

export const ConnectLink = () => { const { t } = useI18n(); return <Link href="/dashboard/accounts" className={btn("primary")}>{t("ربط حساب", "Connect an account")}</Link>; };
export type AccountRow = Json<Account> & { id: string };
