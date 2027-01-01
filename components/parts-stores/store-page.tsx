"use client";

import { useEffect } from "react";
import Link from "next/link";
import { Clock, Map as MapIcon, MapPin, Settings2, Store as StoreIcon } from "lucide-react";
import { FollowButton, ReportLink } from "@/components/electronics/contact";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { SmartImage } from "@/components/listing-images/smart-image";
import { ShareButton } from "@/components/share-button";
import { useAuth } from "@/contexts/AuthContext";
import { usePartFavorites, useShop } from "@/hooks/parts-stores/use-parts";
import { record } from "@/lib/parts-stores/client";
import { REPORT_TARGETS, STATUSES, countLabel, shopLink, type PartsShop } from "@/lib/parts-stores/core";
import { brandName } from "@/lib/parts-stores/fit";
import { ShopContact } from "./contact";
import { PartsResults, PartsSearchBox, usePartsSearch } from "./search-list";
import { ShopStaffPanel } from "./staff-tools";
import { PartsHead, ShopName } from "./ui";

function ShopBody({ shop: s, mine }: { shop: PartsShop; mine: boolean }) {
  const { loading: checking } = useAuth();
  const favorites = usePartFavorites();
  const search = usePartsSearch(s.uid);
  useEffect(() => {
    if (!checking && !mine && s.visible) record("view", { storeId: s.uid });
  }, [checking, mine, s.visible, s.uid]);
  const fact = "flex items-start gap-2 text-sm text-slate-600 dark:text-slate-300";
  return (
    <div className="space-y-6">
      <section className="card overflow-hidden p-0">
        <div className="relative h-36 bg-gradient-to-bl from-brand-600 via-brand-800 to-ink sm:h-56">
          {s.cover && <SmartImage src={s.cover} alt="" boxRatio={3} priority sizes="(max-width: 1280px) 100vw, 1200px" />}
        </div>
        <div className="p-4 sm:p-6">
          <div className="relative -mt-14 mb-3 h-24 w-24 overflow-hidden rounded-full border-4 border-white bg-brand-50 dark:border-slate-900 dark:bg-brand-900 sm:-mt-16">
            {s.logo ? <SmartImage src={s.logo} alt={`شعار ${s.name}`} boxRatio={1} priority sizes="96px" />
              : <span className="grid h-full place-items-center text-3xl font-black text-brand-700 dark:text-brand-200">{[...s.name][0]}</span>}
          </div>
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
            <div className="min-w-0 space-y-4">
              <div>
                <h1><ShopName shop={s} className="text-2xl font-black text-slate-950 dark:text-white" /></h1>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-300">{[s.city, countLabel(s.itemsCount)].filter(Boolean).join(" · ")}</p>
              </div>
              {!s.visible && <p className="badge">{s.status === "approved" ? "المحل مغلق مؤقتاً، ولا يراه الزبائن" : STATUSES[s.status]}</p>}
              {s.brands.length > 0 && <ul aria-label="الماركات" className="flex flex-wrap gap-2">{s.brands.map((b) => <li key={b} className="badge">{brandName(b)}</li>)}</ul>}
              {s.about && <p className="whitespace-pre-line break-words text-[15px] leading-8 text-slate-700 dark:text-slate-200">{s.about}</p>}
              <div className="space-y-1.5">
                {s.city && <p className={fact}><MapPin size={17} aria-hidden="true" className="mt-0.5 shrink-0" /> {s.city}</p>}
                {s.address && <p className={fact}><MapIcon size={17} aria-hidden="true" className="mt-0.5 shrink-0" /> <span className="min-w-0 break-words">{s.address}</span></p>}
                {s.hours && <p className={fact}><Clock size={17} aria-hidden="true" className="mt-0.5 shrink-0" /> <span className="min-w-0 break-words">{s.hours}</span></p>}
              </div>
            </div>
            <div className="space-y-3">
              {mine ? <Link href="/parts/my-store" className="btn-primary w-full"><Settings2 size={17} /> إدارة المحل</Link> : s.visible && <ShopContact shop={s} />}
              {/* A link to a shop nobody else can open is no use. */}
              {s.visible && (
                <div className="flex flex-wrap items-center gap-2">
                  {!mine && <FollowButton uid={s.uid} following="تتابع هذا المحل" />}
                  <ShareButton title={s.name} text={s.name} url={shopLink(s.uid)} />
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
      <ShopStaffPanel shop={s} />
      <PartsSearchBox {...search} />
      {s.visible && <PartsResults query={search.query} favorites={mine ? undefined : favorites} />}
      {!mine && s.visible && <div className="flex justify-center"><ReportLink label="الإبلاغ عن المحل" targetUserId={s.uid} about={{ targetType: REPORT_TARGETS.store }} /></div>}
    </div>
  );
}

/** `initial`: the shop as the server saw it, shown until the live one arrives. */
export function ShopPage({ uid, initial = null }: { uid: string; initial?: PartsShop | null }) {
  const { user, isAdmin } = useAuth();
  const live = useShop(uid);
  const s = live.value ?? (live.loading || live.failed ? initial : null);
  const mine = user?.uid === uid;
  return (
    <>
      <PartsHead title="محل قطع غيار" heading={false} />
      {s && (s.visible || mine || isAdmin) ? <ShopBody shop={s} mine={mine} />
        : live.loading ? <Loading />
        : live.failed ? <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />
        : <Message icon={StoreIcon} text="هذا المحل غير متاح حالياً" action={<Link href="/parts/stores" className="btn-primary">محلات قطع الغيار</Link>} />}
    </>
  );
}
