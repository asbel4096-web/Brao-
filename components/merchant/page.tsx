"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock3, Heart, MapPin, MessageCircle, Phone, QrCode, Settings2, Star } from "lucide-react";
import { ReportLink } from "@/components/electronics/contact";
import { QrSheet } from "@/components/electronics/store-tools";
import { Block, Chip, tool } from "@/components/electronics/ui";
import { SmartImage } from "@/components/listing-images/smart-image";
import { Message, Retry } from "@/components/real-estate/ui";
import { ShareButton } from "@/components/share-button";
import { StoryViewer } from "@/components/trader/story-viewer";
import { StoriesRings } from "@/components/trader/trader-profile-header";
import { ReviewsTab } from "@/components/trader/trader-tabs";
import { TraderStorefront } from "@/components/trader/trader-storefront";
import { VerificationBadge } from "@/components/verification/verification-badge";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useDealerStories, useStoriesByCategory } from "@/hooks/dealer/use-dealer-stories";
import { useNow } from "@/hooks/electronics/use-electronics";
import { useMerchant, useDepartments } from "@/hooks/merchant/use-merchant";
import { useFeatureFlag } from "@/hooks/features/use-feature-flag";
import { useTraderChat } from "@/hooks/use-trader-chat";
import { useFollowTraderState } from "@/hooks/useListingEngagement";
import { useTraderProfile } from "@/hooks/useTraderProfile";
import type { StoryCategory } from "@/lib/dealer/stories";
import { departmentLabel, openState, openText, tripoliDay, typeLabel, withoutPhones, type Merchant } from "@/lib/merchant/core";
import { SITE_URL } from "@/lib/seo";
import { ownedHandle, trackStoreEvent } from "@/lib/storefront/client";
import { SORT_LABELS, STORE_SORTS, parseSort, storePath, type StoreSort } from "@/lib/storefront/core";
import { cn, formatNumber, normalizeLibyanPhone } from "@/lib/utils";
import { isVerifiedNow } from "@/lib/wallet/verification";
import { About } from "./about";
import { Section, Waiting } from "./sections";

/** Staff see the merchant page while the flag is closed; for everybody else nothing changes. */
export function StaffMerchant({ uid, children }: { uid: string; children: ReactNode }) {
  const { isAdmin } = useAuth();
  const open = useFeatureFlag("unified_merchant");
  return isAdmin && !open ? <Trial uid={uid}>{children}</Trial> : <>{children}</>;
}
function Trial({ uid, children }: { uid: string; children: ReactNode }) {
  const m = useMerchant(uid).value;
  return m?.visible ? <Body uid={uid} merchant={m} realEstate={false} preview={null} /> : <>{children}</>;
}

/** `merchant`: as the server saw it, without phone numbers. Whoever signed in gets the live one. */
export function MerchantPage({ uid, merchant, path, realEstate, preview }: {
  uid: string; merchant: Merchant; path: string; realEstate: boolean; preview: ReactNode;
}) {
  const { user } = useAuth();
  const live = useMerchant(user ? uid : null);
  // Stopped or deleted since the server looked.
  if (user && !live.loading && !live.failed && !live.value?.visible) return <TraderStorefront uid={uid} />;
  return <Body uid={uid} merchant={user && live.value ? live.value : withoutPhones(merchant)} path={path} realEstate={realEstate} preview={preview} />;
}

const button = "inline-flex min-h-11 items-center justify-center gap-1.5 rounded-2xl px-4 text-sm font-black transition";
const plain = cn(button, "border border-slate-200 bg-white text-slate-900 hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-white");

function Body({ uid, merchant: m, path: known, realEstate, preview }: {
  uid: string; merchant: Merchant; path?: string; realEstate: boolean; preview: ReactNode;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const now = useNow(60_000);
  const trader = useTraderProfile(uid);
  const items = useMemo(() => [...trader.listings, ...trader.services], [trader.listings, trader.services]);
  const departments = useDepartments(uid, m.departments, items, trader.listingsRead ?? (trader.missing ? false : null), realEstate);
  const { isFollowing, toggleFollow, isOwnProfile: mine } = useFollowTraderState(uid);
  const message = useTraderChat(trader.profile, trader.listings, trader.services);
  const { categoryRings } = useDealerStories(uid);
  const [story, setStory] = useState<StoryCategory | null>(null);
  const { stories } = useStoriesByCategory(uid, story || undefined);
  const [path, setPath] = useState(known ?? storePath(uid));
  const [tab, setTab] = useState<string | null>(null);
  const [sort, setSort] = useState<StoreSort>("newest");
  const [qr, setQr] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => trackStoreEvent(uid, "visit"), [uid]);
  const username = trader.profile?.username;
  useEffect(() => {
    if (known || !username) return;
    let alive = true;
    ownedHandle(uid, username).then((h) => alive && setPath(storePath(uid, h)));
    return () => void (alive = false);
  }, [uid, known, username]);

  const follow = async () => {
    if (!user) return router.push(`/login?redirect=${encodeURIComponent(`/traders/${uid}`)}`);
    setBusy(true);
    try {
      await toggleFollow();
    } catch {
      toast.error("تعذّر تنفيذ المتابعة. حاول مجدداً.");
    }
    setBusy(false);
  };

  const { shown } = departments;
  const tabs = [...(shown.length > 1 ? ["all"] : []), ...shown, "reviews", "about"];
  // The chosen tab may go away, for example after signing in.
  const active = tab && tabs.includes(tab) ? tab : tabs[0];
  const label = (t: string) => ({ all: "الكل", reviews: "التقييمات", about: "عن المتجر" })[t] ?? departmentLabel(t);
  const at = now === null || m.countryCode !== "LY" ? null : new Date(now);
  const state = at && openState(m.hours, m.countryCode, at);
  const hours = at && state ? openText(state, tripoliDay(at)) : null;
  const wa = normalizeLibyanPhone(m.whatsapp);
  const p = trader.profile;
  const badge = p && (isVerifiedNow(p as never) || p.isVerifiedDealer === true);
  const link = `${SITE_URL}${path}`;
  const choose = (t: string) => {
    setTab(t);
    document.getElementById("merchant-tabs")?.scrollIntoView({ block: "nearest" });
  };

  return (
    <div dir="rtl" className="container max-w-5xl py-4 pb-28 sm:py-6">
      <section className="card overflow-hidden">
        <div className="relative h-36 overflow-hidden bg-gradient-to-l from-brand-600 to-brand-900 sm:h-56">
          {m.cover && <SmartImage src={m.cover} alt="" boxRatio={3} priority sizes="(max-width: 1024px) 100vw, 1024px" />}
        </div>
        <div className="px-4 pb-5 sm:px-6">
          <div className="relative -mt-12 mb-3 h-24 w-24 overflow-hidden rounded-3xl border-4 border-white bg-brand-50 dark:border-slate-900 dark:bg-brand-900">
            {m.logo ? <SmartImage src={m.logo} alt={`شعار ${m.name}`} boxRatio={1} priority sizes="96px" />
              : <span className="grid h-full place-items-center text-3xl font-black text-brand-700 dark:text-brand-200">{m.name.slice(0, 1)}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="min-w-0 break-words text-xl font-black text-slate-950 dark:text-white sm:text-2xl">{m.name}</h1>
            {badge && <VerificationBadge user={p as never} size="sm" />}
          </div>
          <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-slate-600 dark:text-slate-300">
            <span className="font-bold">{typeLabel(m.type)}</span>
            <span className="inline-flex items-center gap-1"><MapPin size={14} aria-hidden="true" /> {m.city}</span>
            {trader.reviewsCount > 0 && (
              <span className="inline-flex items-center gap-1"><Star size={14} className="fill-amber-400 text-amber-400" aria-hidden="true" /> {trader.averageRating.toFixed(1)} ({formatNumber(trader.reviewsCount)})</span>
            )}
            {!!p?.followersCount && <span>{formatNumber(p.followersCount)} متابع</span>}
            {m.createdAt && <span>منذ {new Date(m.createdAt).getUTCFullYear()}</span>}
          </p>
          {hours && (
            <p className={cn("mt-2 inline-flex items-center gap-1.5 text-sm font-bold", state?.state === "open" ? "text-emerald-700 dark:text-emerald-400" : "text-slate-500 dark:text-slate-400")}>
              <Clock3 size={15} aria-hidden="true" /> {hours}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-2">
            {mine ? <Link href="/my-store" className="btn-primary"><Settings2 size={16} /> إدارة متجري</Link> : (
              <>
                <button type="button" onClick={follow} disabled={busy} aria-pressed={isFollowing} className={isFollowing ? plain : cn(button, "bg-brand-700 text-white hover:bg-brand-800 disabled:opacity-60")}>
                  <Heart size={16} className={isFollowing ? "fill-current" : ""} /> {isFollowing ? "تتم المتابعة" : "متابعة"}
                </button>
                {p && p.allowMessages !== false && <button type="button" onClick={message} className={plain}><MessageCircle size={16} /> مراسلة</button>}
                {m.phone && <a href={`tel:${m.phone}`} onClick={() => trackStoreEvent(uid, "call")} className={plain}><Phone size={16} /> اتصال</a>}
                {wa && (
                  <a href={`https://wa.me/${wa}`} target="_blank" rel="noopener noreferrer" onClick={() => trackStoreEvent(uid, "whatsapp")}
                    className={cn(button, "bg-emerald-700 text-white hover:bg-emerald-800")}><MessageCircle size={16} /> واتساب</a>
                )}
              </>
            )}
            <span onClickCapture={() => trackStoreEvent(uid, "share")}><ShareButton title={m.name} text={`${m.name} على براتشو كار`} url={link} /></span>
            <button type="button" className={tool} onClick={() => setQr(true)}><QrCode size={17} /> رمز QR</button>
          </div>
          <StoriesRings rings={categoryRings} isOwner={mine} onOpen={setStory} onAdd={() => router.push("/profile/edit?tab=stories")} />
        </div>
      </section>

      <div id="merchant-tabs" className="mt-5">
        {departments.loading ? <>{preview || <Waiting />}</> : (
          <>
            <div role="tablist" aria-label="أقسام المتجر" className="no-scrollbar -mx-4 flex gap-1 overflow-x-auto border-b border-slate-200 px-4 dark:border-slate-800">
              {tabs.map((t) => (
                <button key={t} type="button" role="tab" id={`tab-${t}`} aria-selected={t === active} aria-controls="merchant-panel" onClick={() => choose(t)}
                  className={cn("min-h-11 shrink-0 whitespace-nowrap border-b-2 px-3 text-sm font-black transition",
                    t === active ? "border-brand-700 text-brand-700 dark:border-brand-300 dark:text-brand-300" : "border-transparent text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white")}>
                  {label(t)}{shown.includes(t) && departments.count(t) ? <span className="ms-1 text-xs font-bold opacity-75">{formatNumber(departments.count(t)!)}</span> : null}
                </button>
              ))}
            </div>
            <div id="merchant-panel" role="tabpanel" aria-labelledby={`tab-${active}`} className="pt-4">
              {!shown.length && tab === null && <Message icon={Settings2} text="لا توجد إعلانات معروضة حالياً" />}
              {shown.includes(active) && !(active === "real_estate" && !user) && !departments.failed(active) && (
                <div className="no-scrollbar mb-4 flex gap-2 overflow-x-auto" role="group" aria-label="ترتيب">
                  {STORE_SORTS.map((s) => <Chip key={s} selected={s === sort} onClick={() => setSort(parseSort(s))}>{SORT_LABELS[s]}</Chip>)}
                </div>
              )}
              {active === "all" ? (
                <div className="space-y-8">
                  {shown.map((d) => (
                    <div key={d}>
                      <Block title={departmentLabel(d)}><Section uid={uid} department={d} departments={departments} sort="newest" few /></Block>
                      {!departments.failed(d) && !(d === "real_estate" && !user) && (
                        <button type="button" onClick={() => choose(d)} className="mt-3 min-h-11 text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">عرض الكل في {departmentLabel(d)}</button>
                      )}
                    </div>
                  ))}
                </div>
              ) : active === "reviews" ? (
                <ReviewsTab traderUid={uid} reviews={trader.reviews} averageRating={trader.averageRating} reviewsCount={trader.reviewsCount} />
              ) : active === "about" ? <About merchant={m} profile={p} now={now} />
                : <Section key={active} uid={uid} department={active} departments={departments} sort={sort} />}
            </div>
          </>
        )}
      </div>
      {trader.listingsRead === false && !shown.length && <div className="flex justify-center"><Retry onClick={() => window.location.reload()} /></div>}
      {!mine && <div className="mt-8 flex justify-center"><ReportLink label="الإبلاغ عن المتجر" targetUserId={uid} /></div>}
      <QrSheet name={m.name} link={link} file={path.replace(/^.*[/@]/, "")} open={qr} onClose={() => setQr(false)} />
      {story && stories.length > 0 && (
        <StoryViewer open onClose={() => setStory(null)} stories={stories} category={story} dealerName={m.name} dealerLogo={m.logo ?? undefined} />
      )}
    </div>
  );
}
