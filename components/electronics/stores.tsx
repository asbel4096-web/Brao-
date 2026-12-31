"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { BadgeCheck, Clock, Map as MapIcon, MapPin, QrCode, Search, Settings2, Store as StoreIcon, UserCheck, UserPlus } from "lucide-react";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ShareButton } from "@/components/share-button";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useAccount, useBlocked, useCatalog, useFavorites, useFeed, useMember, useRead, useStore } from "@/hooks/electronics/use-electronics";
import { useFollowTraderState } from "@/hooks/useListingEngagement";
import { fetchPage, fetchStores, readSlug, record, storeFits, type MyStore, type StoreFilter } from "@/lib/electronics/client";
import { CITIES, isListingVisible, queryToken, type Store } from "@/lib/electronics/core";
import { matches, parseQuery, pathOf } from "@/lib/electronics/query";
import { storeLink, storePath } from "@/lib/electronics/text";
import { cn, formatNumber } from "@/lib/utils";
import { PRODUCT_GRID, ProductCard } from "./card";
import { ReportLink, StoreContact } from "./contact";
import { StoreStaffPanel } from "./staff-tools";
import { StoreQrSheet, StoreStrip } from "./store-tools";
import { Avatar, Block, Chip, FeedGrid, LOAD_FAILED, Loading, Message, Retry, SectionHead, VerifiedMark, tool } from "./ui";

const EVERY: StoreFilter = { text: "", city: null, verified: false };

function StoreCard({ store: s }: { store: Store }) {
  return (
    <Link href={storePath(s)} className="card flex items-center gap-3 p-4 transition hover:border-brand-300">
      <Avatar name={s.name} src={s.logo ?? ""} />
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-1.5">
          <span className="truncate font-black text-slate-900 dark:text-white">{s.name}</span>
          {s.verified && <VerifiedMark label={false} />}
        </span>
        <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1"><MapPin size={13} /> {s.city}</span>
          <span>عدد المنتجات: {formatNumber(s.productsCount)}</span>
        </span>
      </span>
    </Link>
  );
}

export function StoresList() {
  const [filter, setFilter] = useState(EVERY);
  const [text, setText] = useState("");
  const [short, setShort] = useState(false);
  const blocked = useBlocked();
  const all = useFeed<Store>(`stores ${JSON.stringify(filter)}`, (c) => fetchStores(filter, c), (s) => s.uid, (s) => storeFits(filter, s), true);
  const feed = { ...all, items: all.items.filter((s) => !blocked(s.uid)) };
  const used = JSON.stringify(filter) !== JSON.stringify(EVERY);
  const reset = () => (setText(""), setShort(false), setFilter(EVERY));
  return (
    <>
      <SectionHead title="متاجر الإلكترونيات" />
      <div className="mb-6 space-y-3">
        <form role="search" className="flex max-w-2xl gap-2" onSubmit={(e) => {
          e.preventDefault();
          if (text.trim() && !queryToken(text)) return setShort(true);
          setFilter({ ...filter, text: text.trim() });
        }}>
          <div className="relative min-w-0 flex-1">
            <Search size={18} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
            <input type="search" enterKeyHint="search" dir="auto" className="input h-12 pr-11" maxLength={60} value={text} placeholder="ابحث باسم المتجر" aria-label="ابحث باسم المتجر"
              onChange={(e) => {
                setText(e.target.value);
                setShort(false);
                if (!e.target.value && filter.text) setFilter({ ...filter, text: "" });
              }} />
          </div>
          <button type="submit" className="btn-primary h-12">بحث</button>
        </form>
        {short && <p role="alert" className="text-sm font-bold text-rose-600">اكتب كلمة من حرفين على الأقل</p>}
        <div className="flex flex-wrap items-center gap-2">
          <label className={tool}>
            <MapPin size={16} aria-hidden="true" />
            <select aria-label="المدينة" value={filter.city ?? ""} onChange={(e) => setFilter({ ...filter, city: e.target.value || null })} className="bg-transparent outline-none dark:bg-slate-900">
              <option value="">كل المدن</option>
              {CITIES.map((c) => <option key={c}>{c}</option>)}
            </select>
          </label>
          <Chip icon={BadgeCheck} selected={filter.verified} onClick={() => setFilter({ ...filter, verified: !filter.verified })}>المتاجر الموثّقة</Chip>
        </div>
      </div>
      <FeedGrid feed={feed} idOf={(s) => s.uid} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" card={(s) => <StoreCard store={s} />}
        empty={<Message icon={StoreIcon} text={used ? "لا توجد متاجر تطابق بحثك. اكتب كلمة كاملة من اسم المتجر." : "لا توجد متاجر حالياً"}
          action={used && <button type="button" className="btn-secondary" onClick={reset}>مسح البحث والفلاتر</button>} />} />
    </>
  );
}

const Gone = () => (
  <Message icon={StoreIcon} text="هذا المتجر غير متاح حالياً" action={<Link href="/electronics/stores" className="btn-primary">متاجر الإلكترونيات</Link>} />
);

function FollowButton({ uid }: { uid: string }) {
  const { isFollowing, loading, toggleFollow } = useFollowTraderState(uid);
  const member = useMember();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const toggle = async () => {
    setBusy(true);
    await toggleFollow().catch(() => toast.error("تعذّر تنفيذ المتابعة. حاول مرة أخرى."));
    setBusy(false);
  };
  const Icon = isFollowing ? UserCheck : UserPlus;
  return (
    <button type="button" disabled={loading || busy} onClick={() => member(() => void toggle())} aria-pressed={isFollowing} className={isFollowing ? "btn-secondary" : "btn-primary"}>
      <Icon size={17} /> {isFollowing ? "تتابع هذا المتجر" : "متابعة"}
    </button>
  );
}

/** `live`: the store as it is now, with the version a reviewer decides about. */
function StoreBody({ store: s, live, mine }: { store: Store; live: MyStore | null; mine: boolean }) {
  const { loading: checking, isAdmin } = useAuth();
  const account = useAccount(s.uid);
  const favorites = useFavorites();
  const { categories } = useCatalog();
  const [qr, setQr] = useState(false);
  const query = parseQuery({ store: s.uid });
  const feed = useFeed(pathOf(query), (c) => fetchPage(query, c), (l) => l.id,
    (l) => isListingVisible(l.status, l.expiresAt, Date.now()) && matches(query, l, Date.now()), true);
  useEffect(() => {
    if (!checking && !mine && s.visible) record("view", { storeId: s.uid });
  }, [checking, mine, s.visible, s.uid]);
  const fact = "flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300";
  const number = "block text-lg font-black text-slate-950 dark:text-white";
  return (
    <div className="space-y-8">
      <section className="card overflow-hidden p-0">
        <div className="relative h-36 bg-gradient-to-bl from-brand-600 via-brand-800 to-ink sm:h-56">
          {s.cover && <SmartImage src={s.cover} alt="" boxRatio={3} priority sizes="(max-width: 1280px) 100vw, 1200px" />}
        </div>
        <div className="p-4 sm:p-6">
          <div className="relative -mt-14 mb-3 h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-brand-50 dark:border-slate-900 dark:bg-brand-900 sm:-mt-16">
            {s.logo ? <SmartImage src={s.logo} alt={`شعار ${s.name}`} boxRatio={1} priority sizes="96px" />
              : <span className="grid h-full place-items-center text-3xl font-black text-brand-700 dark:text-brand-200">{s.name.slice(0, 1)}</span>}
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h1 className="break-words text-2xl font-black text-slate-950 dark:text-white">{s.name}</h1>
                {s.verified && <VerifiedMark />}
              </div>
              <div className="flex flex-wrap gap-x-8 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
                <span><b className={number}>{formatNumber(s.productsCount)}</b> منتجات</span>
                <span><b className={number}>{account ? formatNumber(account.followers) : "…"}</b> متابعون</span>
                <Link href={`/traders/${encodeURIComponent(s.uid)}`} className="hover:underline">
                  <b className={number}>{account?.rating ? account.rating.toFixed(1) : "-"}</b>
                  {account?.reviews ? `التقييمات: ${formatNumber(account.reviews)}` : "لا تقييمات بعد"}
                </Link>
              </div>
              {(!s.visible || (mine && s.needsRecheck)) && <StoreStrip store={s} mine={mine} />}
              {s.bio && <p className="whitespace-pre-line break-words text-[15px] leading-8 text-slate-700 dark:text-slate-200">{s.bio}</p>}
              <div className="space-y-1.5">
                <p className={fact}><MapPin size={17} className="mt-0.5 shrink-0" /> {s.city}</p>
                {s.address && <p className={fact}><MapIcon size={17} className="mt-0.5 shrink-0" /> <span className="min-w-0 break-words">{s.address}</span></p>}
                {s.hours && <p className={fact}><Clock size={17} className="mt-0.5 shrink-0" /> <span className="min-w-0 break-words">{s.hours}</span></p>}
              </div>
            </div>
            <div className="space-y-3">
              {mine ? <Link href="/electronics/my-store" className="btn-primary w-full"><Settings2 size={17} /> إدارة المتجر</Link>
                : s.visible && <StoreContact store={s} seller={{ uid: s.uid, name: s.name, picture: s.logo ?? "", account }} />}
              <div className="flex flex-wrap items-center gap-2">
                {!mine && s.visible && <FollowButton uid={s.uid} />}
                {/* A link to a store nobody else can open is no use. */}
                {s.visible && (
                  <>
                    <button type="button" className={tool} onClick={() => setQr(true)}><QrCode size={17} /> رمز QR</button>
                    <ShareButton title={s.name} text={s.name} url={storeLink(s)} />
                  </>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>
      {isAdmin && live && <StoreStaffPanel key={s.uid} store={live} />}
      <Block title="منتجات المتجر" more={pathOf(query)} moreLabel="بحث وفلترة">
        <FeedGrid feed={feed} idOf={(l) => l.id} className={PRODUCT_GRID}
          card={(l) => <ProductCard listing={l} category={categories.find((c) => c.id === l.categoryId)} favorites={favorites} />}
          empty={<Message icon={StoreIcon} text="لا توجد منتجات منشورة هنا حالياً" />} />
      </Block>
      {!mine && s.visible && <div className="flex justify-center"><ReportLink label="الإبلاغ عن المتجر" targetUserId={s.uid} /></div>}
      <StoreQrSheet store={s} open={qr} onClose={() => setQr(false)} />
    </div>
  );
}

/** `initial`: the store as the server saw it, shown until the live one arrives. */
export function StorePage({ uid, initial = null }: { uid: string; initial?: Store | null }) {
  const { user, isAdmin } = useAuth();
  const live = useStore(uid);
  const s = live.value ?? (live.loading || live.failed ? initial : null);
  const mine = user?.uid === uid;
  // The rules let staff read every status.
  const open = s && (s.visible || mine || isAdmin);
  return (
    <>
      <SectionHead title="صفحة المتجر" heading={false} />
      {open ? <StoreBody store={s} live={live.value} mine={mine} />
        : live.loading ? <Loading />
        : live.failed ? <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />
        : <Gone />}
    </>
  );
}

/** The printed link: finds whose store it is when the server could not, then shows it. */
export function StoreLinkPage({ slug, initial }: { slug: string; initial: Store | null }) {
  const read = useRead(initial ? null : `slug ${slug}`, () => readSlug(slug));
  const uid = initial?.uid ?? read.value;
  if (uid) return <StorePage uid={uid} initial={initial} />;
  return (
    <div className={cn(read.loading && "min-h-60")}>
      <SectionHead title="صفحة المتجر" heading={false} />
      {read.loading ? <Loading /> : read.failed ? <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} /> : <Gone />}
    </div>
  );
}
