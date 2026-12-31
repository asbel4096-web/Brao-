"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Building2, ClipboardList, FileX, Heart, Pencil } from "lucide-react";
import { ShareButton } from "@/components/share-button";
import { useAuth } from "@/contexts/AuthContext";
import { useAdvertiser, useFavorites, useFeed } from "@/hooks/real-estate/use-real-estate";
import { fetchByAdvertiser, fetchByStatus, fetchMine, readProperty } from "@/lib/real-estate/client";
import { agentPath, isListedForOwner, officePath, isPropertyVisible, type Property } from "@/lib/real-estate/core";
import { PROJECTS_PATH } from "@/lib/real-estate/projects";
import { REQUESTS_PATH } from "@/lib/real-estate/requests";
import { SITE_URL } from "@/lib/seo";
import { BusinessQueue } from "./business-review";
import { PackageTile } from "./package-use";
import { CompanyProjects, ProjectQueue } from "./projects";
import { AdvertiserTile, Avatar, ContactBar, ReportLink } from "./contact";
import { OwnerBar, STATUS_LABELS, StatusStrip } from "./owner-tools";
import { FavoriteButton, PropertyCard } from "./property-card";
import { AgentStaffPanel, PropertyStaffPanel } from "./staff-tools";
import { CardsSkeleton, Chips, FeedGrid, GRID, Message, Retry, SectionHead } from "./ui";

export function MyProperties() {
  const { user } = useAuth();
  const uid = user?.uid ?? "";
  const advertiser = useAdvertiser(uid);
  const feed = useFeed(`mine:${uid}`, uid ? (c) => fetchMine(uid, c) : null, isListedForOwner);
  // Read again after an action; null: the owner deleted it.
  const [changed, setChanged] = useState<Record<string, Property | null>>({});
  const reload = async (id: string) => {
    const p = await readProperty(id, true);
    setChanged((c) => ({ ...c, [id]: p && isListedForOwner(p) ? p : null }));
  };
  const shown = { ...feed, items: feed.items.flatMap((p) => (p.id in changed ? changed[p.id] ?? [] : p)) };
  return (
    <>
      <SectionHead title="إعلاناتي العقارية" />
      <div className="mb-4 max-w-md space-y-2">
        <AdvertiserTile uid={uid} advertiser={advertiser} line="صفحتك كما يراها المهتمون" />
        <PackageTile uid={uid} />
      </div>
      <nav aria-label="أقسامك" className="mb-6 flex flex-wrap gap-2">
        <Link href={PROJECTS_PATH} className="btn-secondary"><Building2 size={16} /> المشاريع السكنية</Link>
        <Link href={REQUESTS_PATH} className="btn-secondary"><ClipboardList size={16} /> طلبات العقارات</Link>
      </nav>
      <FeedGrid feed={shown}
        empty={<Message icon={Building2} text="لم تضف أي عقار بعد" action={<Link href="/real-estate/add" className="btn-action">أضف عقارك</Link>} />}
        card={(p) => (
          <PropertyCard key={p.id} property={p} footer={(
            <div className="space-y-3 border-t border-slate-100 p-3 dark:border-slate-800">
              <StatusStrip property={p} />
              <OwnerBar property={p} onChanged={() => reload(p.id)} />
            </div>
          )} />
        )} />
    </>
  );
}

/** Listings read at a time: each is one read. */
const FAVORITES_STEP = 12;

export function FavoriteProperties() {
  const favorites = useFavorites();
  const [read, setRead] = useState<Record<string, Property | null | "failed">>({});
  const [count, setCount] = useState(FAVORITES_STEP);
  const asked = useRef(new Set<string>());
  const ids = favorites.ids?.slice(0, count) ?? [];
  const wanted = ids.join();
  useEffect(() => {
    for (const id of wanted ? wanted.split(",") : []) {
      if (asked.current.has(id)) continue;
      asked.current.add(id);
      readProperty(id).then((p) => setRead((r) => ({ ...r, [id]: p })), () => setRead((r) => ({ ...r, [id]: "failed" })));
    }
  }, [wanted]);

  if (favorites.failed || ids.some((id) => read[id] === "failed"))
    return <><SectionHead title="العقارات المفضلة" /><Message icon={Building2} text="تعذّر تحميل العقارات. تحقّق من اتصالك." action={<Retry onClick={() => window.location.reload()} />} /></>;
  return (
    <>
      <SectionHead title="العقارات المفضلة" />
      {favorites.ids === null ? <CardsSkeleton /> : !ids.length ? (
        <Message icon={Heart} text="لم تحفظ أي عقار بعد" action={<Link href="/real-estate" className="btn-primary">تصفّح العقارات</Link>} />
      ) : (
        <>
          <div className={GRID}>
            {ids.map((id) => {
              const p = read[id];
              if (p === undefined) return <div key={id} className="skeleton h-80" />;
              if (p && p !== "failed" && isPropertyVisible(p.status, p.expiresAt, Date.now())) return <PropertyCard key={id} property={p} favorites={favorites} />;
              return (
                <div key={id} className="card relative grid min-h-48 place-items-center p-6 text-center text-sm font-bold text-slate-500">
                  <span><FileX className="mx-auto mb-2" size={30} /> لم يعد هذا العقار متاحاً</span>
                  <FavoriteButton id={id} favorites={favorites} className="absolute left-3 top-3" />
                </div>
              );
            })}
          </div>
          {favorites.ids.length > count && (
            <button type="button" onClick={() => setCount(count + FAVORITES_STEP)} className="btn-secondary mx-auto mt-6 flex">عرض المزيد</button>
          )}
        </>
      )}
    </>
  );
}

export function AdvertiserPage({ uid }: { uid: string }) {
  const { user } = useAuth();
  const reportId = useSearchParams().get("report");
  const favorites = useFavorites();
  const advertiser = useAdvertiser(uid);
  const { card } = advertiser;
  const mine = user?.uid === uid;
  const feed = useFeed(`agent:${uid}`, user ? (c) => fetchByAdvertiser(uid, c) : null);
  return (
    <>
      <SectionHead title="صفحة المعلن" />
      <div className="mb-8 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className="rounded-[28px] bg-gradient-to-bl from-brand-600 via-brand-800 to-ink p-5 text-white sm:p-7">
          <div className="flex items-center gap-4">
            <Avatar name={advertiser.name} src={advertiser.picture} className="h-20 w-20 text-3xl" />
            <div className="min-w-0">
              <h2 className="break-words text-xl font-black">{advertiser.name}</h2>
              <p className="mt-1.5 flex flex-wrap items-center gap-2 text-sm text-brand-100">
                {card?.typeLabel && <span className="rounded-full bg-action-600 px-3 py-1 text-xs font-black text-white">{card.typeLabel}</span>}
                {card?.packageUntil && card.packageUntil > Date.now() ? <span className="rounded-full bg-white/20 px-3 py-1 text-xs font-black text-white">مميز</span> : null}
                {card?.city}
              </p>
            </div>
          </div>
          {card?.bio && <p className="mt-4 whitespace-pre-line break-words leading-7">{card.bio}</p>}
          {card?.staffHidden && (
            <div className="mt-4 rounded-2xl bg-white/10 p-3 text-sm">
              <p className="font-black">أخفت الإدارة هذه البطاقة عن الزوار</p>
              {card.hiddenReason && <p className="mt-1 whitespace-pre-line text-brand-100">{card.hiddenReason}</p>}
            </div>
          )}
          {mine && !advertiser.loading && !card && (
            <p className="mt-4 text-sm text-brand-100">أضف اسمك أو اسم مكتبك وشعارك ورقمك ليعرفك المهتمون بعقاراتك.</p>
          )}
        </section>
        <div className="space-y-3">
          {card && <AgentStaffPanel card={card} reportId={reportId} />}
          {mine ? (
            <Link href="/real-estate/card" className="btn-primary w-full"><Pencil size={17} /> {card ? "تعديل بطاقتي" : "أضف بطاقتك"}</Link>
          ) : (
            <ContactBar ownerId={uid} advertiser={advertiser} phone={card?.phone ?? null} />
          )}
          <div className="flex items-center justify-center gap-1">
          <ShareButton title={advertiser.name} text={advertiser.name} url={`${SITE_URL}${card?.handle ? officePath(card.handle) : agentPath(uid)}`} />
          {/* A card is what a visitor reports here; without one there are only the account and the listings. */}
          {card && !mine && <ReportLink label="الإبلاغ عن بطاقة المعلن" targetUserId={uid} />}
          </div>
        </div>
      </div>
      <CompanyProjects uid={uid} />
      <h2 className="mb-3 text-lg font-black text-slate-950 dark:text-white">عقارات المعلن</h2>
      <FeedGrid feed={feed} favorites={mine ? undefined : favorites} empty={<Message icon={Building2} text="لا توجد عقارات منشورة هنا حالياً" />} />
    </>
  );
}

const BUSINESS_TAB = "business", PROJECTS_TAB = "projects";
const REVIEW_TABS = { ...STATUS_LABELS, [PROJECTS_TAB]: "المشاريع السكنية", [BUSINESS_TAB]: "مستندات المكاتب والشركات" };
/** The review queue, oldest first. The decision is taken on the card or on the listing's page. */
export function ReviewQueue({ business = false }: { business?: boolean }) {
  const { user } = useAuth();
  const [status, setStatus] = useState(business ? BUSINESS_TAB : "pending");
  const own = status === BUSINESS_TAB || status === PROJECTS_TAB; // these read their own lists
  const feed = useFeed(`review:${status}`, user && !own ? (c) => fetchByStatus(status, c) : null,
    (p) => p.status === status && (status !== "removed" || p.removedBy === "staff"));
  return (
    <div className="space-y-5" dir="rtl">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 dark:text-white">مراجعة العقارات</h1>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">الأقدم أولاً. افتح الإعلان لترى التفاصيل قبل القرار.</p>
        </div>
        {!own && <Retry onClick={feed.refresh} label="تحديث" />}
      </div>
      <Chips options={REVIEW_TABS} value={status} onChange={(v) => v && setStatus(v)} />
      {status === BUSINESS_TAB ? <BusinessQueue /> : status === PROJECTS_TAB ? <ProjectQueue /> : <FeedGrid feed={feed} empty={<Message icon={Building2} text={status === "pending" ? "لا توجد عقارات تنتظر المراجعة" : "لا توجد عقارات هنا"} />}
        card={(p) => (
          <PropertyCard key={p.id} property={p} footer={(
            <>
              {p.reviewReason && <p className="whitespace-pre-line border-t border-slate-100 p-3 text-xs text-slate-600 dark:border-slate-800 dark:text-slate-300">{p.reviewReason}</p>}
              <PropertyStaffPanel property={p} onDone={feed.refresh} />
            </>
          )} />
        )} />}
    </div>
  );
}
