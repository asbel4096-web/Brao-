"use client";

/** «المشاريع السكنية الجديدة»: list, page, the company's tools and the review queue. */
import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, ChevronLeft, Eye, EyeOff, FileX, Link2, Loader2, MapPin, Pencil, Plus, Trash2 } from "lucide-react";
import { useConfirm } from "@/components/confirm-dialog";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ShareButton } from "@/components/share-button";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAdvertiser, useFavorites, useFeed, useList, useMyBusiness, useWatch } from "@/hooks/real-estate/use-real-estate";
import { errorMessage, fetchMine, fetchUnits } from "@/lib/real-estate/client";
import { AMENITIES, isListedForOwner, projectPath, PROPERTY_TYPES, reviewDecisions, type Property, type ReviewDecision } from "@/lib/real-estate/core";
import { isProjectPublic, PROJECT_STAGES, PROJECTS_PATH, type PropertyProject } from "@/lib/real-estate/projects";
import {
  fetchCompanyProjects, fetchProjects, fetchProjectsByStatus, projectAction, reviewProject, setListingProject, watchMyProjects, watchProject,
} from "@/lib/real-estate/projects-client";
import { SITE_URL } from "@/lib/seo";
import { cn, formatNumber, formatPrice } from "@/lib/utils";
import { AdvertiserTile, ContactBar, ReportLink } from "./contact";
import { CitySelect } from "./fields";
import { ownerButton, STATUS_LABELS } from "./owner-tools";
import { Block, Facts, Gallery, Tags } from "./property-details";
import { PlaceMap } from "./property-map";
import { ReasonSheet, StaffHead, staffBox, useCanReview, type Why } from "./staff-tools";
import { Chips, FeedGrid, GRID, ListGrid, Loading, Message, Retry, SectionHead } from "./ui";

const FAILED = "تعذّر تحميل المشاريع. تحقّق من اتصالك.";
const NEW = `${PROJECTS_PATH}/new`;
export const useIsCompany = () => {
  const proof = useMyBusiness();
  return { loading: proof.loading, company: proof.value?.type === "company" && proof.value.status === "verified" };
};
const DocumentsHint = () => (
  <div className="card mb-5 flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
    <p><b className="block text-slate-950 dark:text-white">لديك شركة عقارية؟</b>أضف مشاريعك بعد أن نقبل مستندات نشاطها التجاري.</p>
    <Link href="/real-estate/business?type=company" className="btn-secondary">مستندات النشاط التجاري</Link>
  </div>
);
const NOTES: Record<string, string> = {
  pending: "نراجع المشروع قبل نشره", changesRequested: "عدّل المشروع ليعود إلى المراجعة", rejected: "عدّل المشروع ليعود إلى المراجعة",
  paused: "لا يظهر المشروع لأحد غيرك", removed: "راسل الدعم إن أردت الاعتراض",
};
const span = (from: number | null, to: number | null, write: (n: number) => string) =>
  from === null ? null : to === null || to === from ? `من ${write(from)}` : `من ${write(from)} إلى ${write(to)}`;

/** `status` says where it stands: for the company and the reviewers. */
export function ProjectCard({ project: p, status }: { project: PropertyProject; status?: boolean }) {
  return (
    <Link href={projectPath(p.id)} className="card flex flex-col overflow-hidden transition hover:border-brand-300 dark:hover:border-brand-700">
      <span className="relative block aspect-[16/10] overflow-hidden bg-slate-100 dark:bg-slate-800">
        {p.images[0] ? <SmartImage src={p.images[0]} alt={p.name} boxRatio={1.6} sizes="(max-width: 480px) 100vw, (max-width: 1024px) 50vw, 400px" />
          : <Building2 className="absolute inset-0 m-auto text-slate-300" size={44} aria-hidden="true" />}
        <span className="absolute right-3 top-3 flex gap-1.5 text-[11px] font-black text-white">
          {p.stageLabel && <span className="rounded-full bg-brand-700 px-2.5 py-1">{p.stageLabel}</span>}
          {status && <span className="rounded-full bg-black/70 px-2.5 py-1">{STATUS_LABELS[p.status] ?? p.status}</span>}
        </span>
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-4">
        <span className="line-clamp-2 font-black leading-6 text-slate-950 dark:text-white">{p.name}</span>
        {p.companyName && <span className="truncate text-xs font-bold text-slate-500 dark:text-slate-400">{p.companyName}</span>}
        <span className="flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400"><MapPin size={13} /> {[p.city, p.district].filter(Boolean).join("، ")}</span>
        <span className="mt-auto flex flex-wrap justify-between gap-x-3 pt-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          {p.priceFrom !== null && <span>يبدأ السعر من <b className="text-sm text-brand-700 dark:text-brand-300">{formatPrice(p.priceFrom)}</b></span>}
          {p.delivery && <span>التسليم المتوقع <bdi>{p.delivery}</bdi></span>}
        </span>
      </span>
    </Link>
  );
}

export function ProjectsPage() {
  const { user } = useAuth();
  const { company, loading } = useIsCompany();
  const [tab, setTab] = useState("all");
  const [city, setCity] = useState("");
  const [stage, setStage] = useState<string | null>(null);
  const mine = company && tab === "mine";
  const feed = useList(`projects:${city}:${stage}`, user && !mine ? (c) => fetchProjects({ city: city || null, stage }, c) : null, isProjectPublic);
  return (
    <>
      <SectionHead title="المشاريع السكنية" />
      {!loading && !company && <DocumentsHint />}
      {company && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <Chips options={{ all: "كل المشاريع", mine: "مشاريع شركتي" }} value={tab} onChange={(v) => v && setTab(v)} />
          <Link href={NEW} className="btn-action"><Plus size={17} /> أضف مشروعاً</Link>
        </div>
      )}
      {mine ? <MyProjects uid={user!.uid} /> : (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <div className="w-52"><CitySelect all value={city} onChange={setCity} /></div>
            <Chips all options={PROJECT_STAGES} value={stage} onChange={setStage} />
          </div>
          <ListGrid feed={feed} failedText={FAILED} empty={<Message icon={Building2} text="لا توجد مشاريع منشورة هنا حالياً" />}
            card={(p) => <ProjectCard key={p.id} project={p} />} />
        </>
      )}
    </>
  );
}

function MyProjects({ uid }: { uid: string }) {
  const [run, setRun] = useState(0);
  const { value, loading, failed } = useWatch<PropertyProject[]>(`projects:${uid}:${run}`, (cb, err) => watchMyProjects(uid, cb, err));
  if (loading) return <Loading />;
  if (failed) return <Message icon={FileX} text={FAILED} action={<Retry onClick={() => setRun(run + 1)} />} />;
  if (!value?.length) return <Message icon={Building2} text="لم تضف أي مشروع بعد" action={<Link href={NEW} className="btn-action">أضف مشروعاً</Link>} />;
  return <div className={GRID}>{value.map((p) => <ProjectCard key={p.id} project={p} status />)}</div>;
}

/** The published projects of a company, on its page. Nothing while loading, without any, or when they cannot be read. */
export function CompanyProjects({ uid }: { uid: string }) {
  const { user } = useAuth();
  const [list, setList] = useState<PropertyProject[]>([]);
  useEffect(() => {
    let alive = true;
    setList([]);
    if (user) fetchCompanyProjects(uid).then((v) => alive && setList(v)).catch(() => {});
    return () => void (alive = false);
  }, [uid, user]);
  if (!list.length) return null;
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-lg font-black text-slate-950 dark:text-white">مشاريع الشركة</h2>
      <div className={GRID}>{list.map((p) => <ProjectCard key={p.id} project={p} />)}</div>
    </section>
  );
}

/** On the page of a listing that is a unit of a project. Nothing when the project is not public. */
export function ProjectOfListing({ id }: { id: string }) {
  const { value: p } = useWatch<PropertyProject>(`project:${id}`, (cb, err) => watchProject(id, cb, err));
  if (!p || !isProjectPublic(p)) return null;
  return (
    <Link href={projectPath(id)} className="card flex items-center gap-3 p-3 transition hover:border-brand-300">
      <span className="relative h-14 w-20 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
        {p.images[0] && <SmartImage src={p.images[0]} alt="" boxRatio={1.4} sizes="80px" />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-xs text-slate-500 dark:text-slate-400">ضمن مشروع</span>
        <span className="block truncate font-black text-slate-900 dark:text-white">{p.name}</span>
      </span>
      <ChevronLeft size={18} className="text-slate-400" />
    </Link>
  );
}

/* -------------------------------- one project -------------------------------- */
export function ProjectDetails({ id }: { id: string }) {
  const { user, isAdmin } = useAuth();
  const { value: p, loading, failed } = useWatch<PropertyProject>(`project:${id}`, (cb, err) => watchProject(id, cb, err));
  const reportId = useSearchParams().get("report");
  const mine = !!p && p.ownerId === user?.uid;
  return (
    <>
      <SectionHead title="تفاصيل المشروع" />
      {p && (mine || isAdmin || isProjectPublic(p)) ? <Details project={p} mine={mine} reportId={reportId} />
        : loading ? <Loading />
        : failed ? <Message icon={FileX} text={FAILED} action={<Retry onClick={() => window.location.reload()} />} />
        : <Message icon={FileX} text="لم يعد هذا المشروع متاحاً" action={<Link href={PROJECTS_PATH} className="btn-primary">المشاريع السكنية</Link>} />}
    </>
  );
}

function Details({ project: p, mine, reportId }: { project: PropertyProject; mine: boolean; reportId: string | null }) {
  const company = useAdvertiser(p.ownerId);
  const favorites = useFavorites();
  const units = useFeed(`units:${p.id}`, (c) => fetchUnits(p.id, c));
  const facts: [string, string][] = [];
  if (p.stageLabel) facts.push(["مرحلة المشروع", p.stageLabel]);
  if (p.delivery) facts.push(["التسليم المتوقع", p.delivery]);
  const types = p.propertyTypes.map((t) => PROPERTY_TYPES[t]).filter(Boolean);
  if (types.length) facts.push(["أنواع الوحدات", types.join("، ")]);
  if (p.units !== null) facts.push(["عدد الوحدات", formatNumber(p.units)]);
  const area = span(p.areaFrom, p.areaTo, formatNumber), price = span(p.priceFrom, p.priceTo, formatPrice);
  if (area) facts.push(["المساحة", `${area} م²`]);
  if (price) facts.push(["السعر", price]);
  const amenities = p.amenities.map((a) => AMENITIES[a]).filter(Boolean);
  return (
    <>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-7">
          <Gallery of={{ id: p.id, title: p.name, images: p.images }} />
          {(mine || !isProjectPublic(p)) && <ProjectStatus project={p} />}
          <div>
            <h2 className="text-2xl font-black leading-10 text-slate-950 dark:text-white">{p.name}</h2>
            <p className="mt-1 flex items-center gap-1 text-sm text-slate-500 dark:text-slate-400"><MapPin size={15} /> {[p.city, p.district].filter(Boolean).join("، ")}</p>
          </div>
          {facts.length > 0 && (
            <Block title="تفاصيل المشروع">
              <Facts rows={facts} />
              <p className="mt-2 text-xs text-slate-500">حسب إفادة الشركة، ولم نتحقق من الموعد والأسعار. اطلب العقد والرخص قبل أي دفع.</p>
            </Block>
          )}
          {amenities.length > 0 && <Block title="المميزات"><Tags all={amenities} /></Block>}
          <Block title="الوصف"><p className="whitespace-pre-line break-words text-[15px] leading-8 text-slate-700 dark:text-slate-200">{p.description}</p></Block>
          {p.location && <Block title="الموقع"><PlaceMap key={`${p.location.lat},${p.location.lng}`} point={p.location} approximate={false} /></Block>}
        </div>
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          <ProjectStaffPanel project={p} reportId={reportId} />
          <AdvertiserTile uid={p.ownerId} advertiser={company} line="الشركة" />
          {mine ? <ProjectOwnerBar project={p} /> : <ContactBar ownerId={p.ownerId} advertiser={company} phone={p.contactPhone} />}
          <div className="flex items-center justify-center gap-1">
            {isProjectPublic(p) && <ShareButton title={p.name} text={p.name} url={`${SITE_URL}${projectPath(p.id)}`} />}
            <ReportLink label="الإبلاغ عن المشروع" targetUserId={p.ownerId} projectId={p.id} />
          </div>
        </aside>
      </div>
      <section className="mt-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-slate-950 dark:text-white">الوحدات المعروضة</h2>
          {mine && p.status !== "removed" && <UnitsButton project={p} onClose={units.refresh} />}
        </div>
        <FeedGrid feed={units} favorites={mine ? undefined : favorites} empty={<Message icon={Building2} text="لم تعرض الشركة وحدات من هذا المشروع بعد" />} />
      </section>
    </>
  );
}

function ProjectStatus({ project: p }: { project: PropertyProject }) {
  const gone = p.status === "removed" && p.removedBy === "owner";
  return (
    <div className="card space-y-1 p-4 text-sm">
      <p className="font-black text-slate-950 dark:text-white">{gone ? "محذوف" : STATUS_LABELS[p.status] ?? p.status}</p>
      {p.reviewReason && <p className="whitespace-pre-line text-slate-800 dark:text-slate-200">{p.reviewReason}</p>}
      {!gone && NOTES[p.status] && <p className="text-xs text-slate-500">{NOTES[p.status]}</p>}
    </div>
  );
}

function ProjectOwnerBar({ project: p }: { project: PropertyProject }) {
  const toast = useToast(), confirm = useConfirm();
  const [busy, setBusy] = useState(false);
  if (p.status === "removed") return null;
  const run = async (action: string, done: string) => {
    if (action === "delete" && !(await confirm({
      title: "حذف المشروع؟", tone: "danger", confirmLabel: "حذف", message: "يختفي المشروع نهائياً ولا يمكنك استعادته. إعلاناتك المرتبطة به تبقى.",
    }))) return;
    setBusy(true);
    try {
      await projectAction(p.id, action);
      toast.success(done);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={`${PROJECTS_PATH}/edit/${encodeURIComponent(p.id)}`} className={ownerButton}><Pencil size={15} /> تعديل المشروع</Link>
      {p.status === "approved" && <button type="button" disabled={busy} className={ownerButton} onClick={() => run("pause", "أُخفي المشروع")}><EyeOff size={15} /> إخفاء</button>}
      {p.status === "paused" && <button type="button" disabled={busy} className={ownerButton} onClick={() => run("resume", "عاد المشروع للظهور")}><Eye size={15} /> إظهار</button>}
      <button type="button" disabled={busy} className={cn(ownerButton, "text-rose-600 dark:text-rose-400")} onClick={() => run("delete", "حُذف المشروع")}><Trash2 size={15} /> حذف</button>
    </div>
  );
}

/** Which of the company's listings are units of the project. Every tick is saved at once. */
function UnitsButton({ project: p, onClose }: { project: PropertyProject; onClose: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="btn-secondary" onClick={() => setOpen(true)}><Link2 size={16} /> اربط إعلاناتك بالمشروع</button>
      <Sheet open={open} title="إعلانات ضمن المشروع" onClose={() => (setOpen(false), onClose())}>{open && <Units project={p} />}</Sheet>
    </>
  );
}
function Units({ project: p }: { project: PropertyProject }) {
  const { user } = useAuth();
  const toast = useToast();
  const feed = useFeed(`link:${p.id}`, user ? (c) => fetchMine(user.uid, c) : null, isListedForOwner);
  const [now, setNow] = useState<Record<string, string | null>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const of = (l: Property) => (l.id in now ? now[l.id] : l.projectId);
  const toggle = async (l: Property) => {
    const to = of(l) === p.id ? null : p.id;
    setBusy(l.id);
    try {
      await setListingProject(l.id, to);
      setNow((x) => ({ ...x, [l.id]: to }));
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(null);
  };
  if (!feed.items.length)
    return feed.loading ? <Loading /> : feed.failed ? <Message icon={FileX} text="تعذّر تحميل العقارات. تحقّق من اتصالك." action={<Retry onClick={feed.refresh} />} />
      : <Message icon={Building2} text="لم تضف أي عقار بعد" action={<Link href="/real-estate/add" className="btn-action">أضف عقارك</Link>} />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600 dark:text-slate-300">يظهر في صفحة المشروع ما كان منشوراً منها.</p>
      <ul className="divide-y divide-slate-100 dark:divide-slate-800">
        {feed.items.map((l) => (
          <li key={l.id}>
            <label className="flex cursor-pointer items-center gap-3 py-3">
              {busy === l.id ? <Loader2 size={18} className="animate-spin" />
                : <input type="checkbox" className="h-5 w-5 accent-brand-700" checked={of(l) === p.id} disabled={busy !== null} onChange={() => toggle(l)} />}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-slate-900 dark:text-white">{l.title}</span>
                <span className="block text-xs text-slate-500">{of(l) && of(l) !== p.id ? "مرتبط الآن بمشروع آخر" : STATUS_LABELS[l.status]}</span>
              </span>
            </label>
          </li>
        ))}
      </ul>
      {feed.hasMore && <button type="button" className="btn-secondary w-full" disabled={feed.loading} onClick={feed.loadMore}>عرض المزيد</button>}
    </div>
  );
}

/* -------------------------------- reviewers -------------------------------- */
const DECISIONS: Record<ReviewDecision, { label: string; done: string; className: string }> = {
  approve: { label: "قبول ونشر", done: "نُشر المشروع", className: "btn-success" },
  requestChanges: { label: "طلب تعديل", done: "أُرسل طلب التعديل إلى الشركة", className: "btn-secondary" },
  reject: { label: "رفض", done: "رُفض المشروع", className: "btn-secondary text-rose-600 dark:text-rose-400" },
  remove: { label: "حذف المشروع بسبب", done: "حُذف المشروع وأُبلغت الشركة", className: "btn-secondary text-rose-600 dark:text-rose-400" },
  restore: { label: "إعادة المشروع", done: "عاد المشروع إلى حالته السابقة", className: "btn-secondary" },
};

function ProjectStaffPanel({ project: p, reportId }: { project: PropertyProject; reportId: string | null }) {
  const toast = useToast(), confirm = useConfirm();
  const [asking, setAsking] = useState<ReviewDecision | null>(null);
  const [busy, setBusy] = useState(false);
  const decisions = useCanReview(p.ownerId) ? reviewDecisions(p) : [];
  if (!decisions.length) return null;
  const send = async (d: ReviewDecision, why: Partial<Why> = {}) => {
    setBusy(true);
    try {
      await reviewProject(p, d, { ...why, reportId });
      toast.success(DECISIONS[d].done);
      setAsking(null);
    } catch (e) {
      toast.error(errorMessage(e));
    }
    setBusy(false);
  };
  const decide = async (d: ReviewDecision) => {
    if (d === "approve") return send(d);
    if (d !== "restore") return setAsking(d);
    if (await confirm({ title: "إعادة المشروع؟", message: "يعود المشروع إلى حالته قبل الحذف.", confirmLabel: "إعادة" })) await send(d);
  };
  return (
    <section className={staffBox}>
      <StaffHead />
      <div className="flex flex-wrap gap-2">
        {decisions.map((d) => <button key={d} type="button" disabled={busy} onClick={() => decide(d)} className={cn(DECISIONS[d].className, "px-4 py-2.5")}>{DECISIONS[d].label}</button>)}
      </div>
      <ReasonSheet key={asking ?? ""} owner="الشركة" title={asking ? DECISIONS[asking].label : ""} decision={asking} busy={busy}
        onClose={() => setAsking(null)} onSend={(w) => asking && send(asking, w)} />
    </section>
  );
}

const QUEUE_TABS = Object.fromEntries(["pending", "rejected", "removed"].map((s) => [s, STATUS_LABELS[s]]));
/** Projects of one status, oldest first. The decision is taken on the project's page. */
export function ProjectQueue() {
  const { user } = useAuth();
  const [status, setStatus] = useState("pending");
  const feed = useList(`project-queue:${status}`, user ? (c) => fetchProjectsByStatus(status, c) : null,
    (p: PropertyProject) => status !== "removed" || p.removedBy === "staff"); // the others the companies deleted themselves
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Chips options={QUEUE_TABS} value={status} onChange={(v) => v && setStatus(v)} />
        <Retry onClick={feed.refresh} label="تحديث" />
      </div>
      <ListGrid feed={feed} failedText={FAILED} card={(p) => <ProjectCard key={p.id} project={p} status />}
        empty={<Message icon={Building2} text={status === "pending" ? "لا توجد مشاريع تنتظر المراجعة" : "لا توجد مشاريع هنا"} />} />
    </div>
  );
}
