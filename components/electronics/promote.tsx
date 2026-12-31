"use client";

/** What the owner can buy for a listing: a paid place, a flash price, an auction. */
import { useState, type ReactNode } from "react";
import Link from "next/link";
import { CheckCircle2, Gavel, Megaphone, PhoneCall, Smartphone, Zap } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useListing, useNow, useRead, useStore, useWatch } from "@/hooks/electronics/use-electronics";
import {
  AUCTION, FLASH, PROMO_DAYS, isFlash, isFlashPrice, isListingVisible, isWholeAmount, percentOff, planLeft, type Subscription,
} from "@/lib/electronics/core";
import { HOURS_LABELS, PROMO_SERVICES, type PromoService } from "@/lib/electronics/deals";
import { readPrices, watchSubscription, type PriceList } from "@/lib/electronics/deals-client";
import { parseAmount } from "@/lib/electronics/form";
import type { Item } from "@/lib/electronics/query";
import { listingPath } from "@/lib/electronics/text";
import { cn, formatPrice } from "@/lib/utils";
import { formatBC } from "@/lib/wallet/types";
import { verifyPhonePath } from "./auction";
import { ProductCard } from "./card";
import { StatusStrip, formatDay } from "./owner-tools";
import { PayBox, usePurchase } from "./pay";
import { Chips, LOAD_FAILED, Loading, Message, Retry, SectionHead } from "./ui";

export const useSubscription = (uid: string | undefined) =>
  useWatch<Subscription>(uid ? `plan ${uid}` : null, (cb, onErr) => watchSubscription(uid as string, cb, onErr));

type Done = { title: string; note: string };
type Shop = { listing: Item; list: PriceList; sub: Subscription | null; trader: boolean; reload: () => void; onDone: (d: Done) => void };

export function PromoteProduct({ id }: { id: string }) {
  const { user } = useAuth();
  const { value: l, loading, failed } = useListing(id);
  const prices = useRead("prices", readPrices);
  const sub = useSubscription(user?.uid);
  const store = useStore(user?.uid);
  const [done, setDone] = useState<Done | null>(null);
  const [kept, setKept] = useState<PriceList | null>(null);
  const list = prices.value ?? kept;
  // While the prices are read again, the page stays as it is.
  if (prices.value && prices.value !== kept) setKept(prices.value);

  const body = () => {
    if (done) {
      return (
        <div role="status" className="py-14 text-center">
          <CheckCircle2 size={60} className="mx-auto text-emerald-500" />
          <h2 className="mt-4 text-2xl font-black text-slate-950 dark:text-white">{done.title}</h2>
          <p className="mt-2 text-slate-600 dark:text-slate-300">{done.note}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            <Link href={listingPath(id)} className="btn-primary">صفحة الإعلان</Link>
            <button type="button" className="btn-secondary" onClick={() => setDone(null)}>خدمة أخرى</button>
          </div>
        </div>
      );
    }
    if (failed || (prices.failed && !list)) return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
    if (loading || !user || !list || sub.loading || store.loading) return <Loading />;
    if (!l || l.ownerId !== user.uid) return <Message icon={Megaphone} text="يمكنك ترويج إعلاناتك فقط" action={<Link href="/electronics/mine" className="btn-primary">إعلاناتي</Link>} />;
    if (!isListingVisible(l.status, l.expiresAt, Date.now())) {
      return <div className="mx-auto max-w-lg space-y-3"><StatusStrip listing={l} /><p className="text-sm font-bold text-slate-600 dark:text-slate-300">يمكنك ترويج الإعلان عندما يكون منشوراً.</p></div>;
    }
    const isStore = store.value?.visible === true;
    // The uses of a plan are for a store that is shown.
    const shop: Shop = { listing: l, list, sub: isStore ? sub.value : null, trader: isStore || !!user.phoneNumber, reload: prices.retry, onDone: setDone };
    return (
      <div className="grid gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        <div className="mx-auto w-full max-w-[260px] lg:sticky lg:top-24 lg:self-start"><ProductCard listing={l} /></div>
        <div className="space-y-6">
          <Places {...shop} />
          <Flash {...shop} />
          {list.auctions && <Auctions {...shop} />}
          {isStore && !shop.sub && <Link href="/electronics-plans" className="block text-center text-sm font-bold text-brand-700 hover:underline dark:text-brand-300">اشتراك المتجر يشمل تمييزاً وعروض فلاش مجانية</Link>}
        </div>
      </div>
    );
  };
  return <><SectionHead title="ترويج المنتج" />{body()}</>;
}

const Card = ({ icon: Icon, title, note, children }: { icon: typeof Zap; title: string; note: string; children: ReactNode }) => (
  <section className="card space-y-4 p-5">
    <div>
      <h2 className="flex items-center gap-2 text-lg font-black text-slate-950 dark:text-white"><Icon size={20} className="text-action-600" /> {title}</h2>
      <p className="mt-1 text-sm leading-7 text-slate-600 dark:text-slate-300">{note}</p>
    </div>
    {children}
  </section>
);
const Trader = ({ id }: { id: string }) => (
  <div className="space-y-3">
    <p className="text-sm font-bold text-slate-700 dark:text-slate-200">هذه الخدمة للمتاجر المعتمدة ولمن أكّد رقم هاتفه.</p>
    <Link href={verifyPhonePath(id)} className="btn-primary"><PhoneCall size={17} /> تأكيد رقم الهاتف</Link>
  </div>
);
const until = (ms: number | null) => (ms === null ? "" : `حتى ${formatDay(ms)}`);

function Places({ listing: l, list, sub, reload, onDone }: Shop) {
  const [kind, setKind] = useState<PromoService>("featured");
  const { busy, buy } = usePurchase(reload);
  const now = Date.now(), service = PROMO_SERVICES[kind];
  const pay = async (price: number | null) => {
    const r = await buy("promo", { listingId: l.id, kind }, price, `${service.title}: ${PROMO_DAYS} أيام`, "إن أُخفي الإعلان تتوقف المدة وتكمل عند ظهوره.");
    if (r) onDone({ title: "بدأ الترويج", note: `${service.title} ${until(r.until)}` });
  };
  return (
    <Card icon={Megaphone} title="ترويج الإعلان" note={`لمدة ${PROMO_DAYS} أيام. الشراء مرة أخرى يمدّد المدة.`}>
      <div role="radiogroup" aria-label="نوع الترويج" className="grid gap-2 sm:grid-cols-2">
        {(Object.keys(PROMO_SERVICES) as PromoService[]).map((k) => {
          const s = PROMO_SERVICES[k], ends = l[s.until] ?? 0;
          return (
            <button key={k} type="button" role="radio" aria-checked={kind === k} disabled={busy} onClick={() => setKind(k)}
              className={cn("rounded-2xl border p-3 text-right transition", kind === k ? "border-brand-600 bg-brand-50 dark:border-brand-400 dark:bg-brand-900/30" : "border-slate-200 hover:border-brand-300 dark:border-slate-700")}>
              <span className="flex items-center justify-between gap-2"><b className="text-slate-950 dark:text-white">{s.title}</b><b className="text-sm text-brand-700 dark:text-brand-300">{formatBC(list.prices[k])}</b></span>
              <span className="mt-1 block text-xs leading-5 text-slate-600 dark:text-slate-300">{s.note}</span>
              {ends > now && <span className="mt-1 block text-xs font-bold text-emerald-700 dark:text-emerald-300">يعمل الآن {until(ends)}</span>}
            </button>
          );
        })}
      </div>
      <PayBox price={list.prices[kind]} left={kind === "featured" ? planLeft(sub, "featured", now) : 0} busy={busy} label={`شراء «${service.title}»`} onPay={pay} />
    </Card>
  );
}

function Flash({ listing: l, list, sub, trader, reload, onDone }: Shop) {
  const { busy, buy } = usePurchase(reload);
  const [typed, setTyped] = useState("");
  const now = useNow(30_000) ?? Date.now();
  const price = parseAmount(typed), good = isFlashPrice(l.price, price);
  const round = (n: number) => Math.round(n * 100) / 100;
  const pay = async (cost: number | null) => {
    const r = await buy("flash", { listingId: l.id, flashPrice: price }, cost, `عرض فلاش بسعر ${formatPrice(price)}؟`, "لا يمكن إلغاء العرض أو تعديل السعر حتى ينتهي.");
    if (r) onDone({ title: "بدأ عرض الفلاش", note: `يظهر السعر الجديد ${FLASH.hours} ساعة ثم يعود السعر السابق` });
  };
  return (
    <Card icon={Zap} title="عرض فلاش" note={`سعر أقل لمدة ${FLASH.hours} ساعة مع السعر السابق ونسبة الخصم وعدّاد، وظهور في صف «عروض الفلاش».`}>
      {isFlash(l, now) ? <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">على هذا الإعلان عرض فلاش الآن.</p>
        : l.auctionId ? <p className="text-sm font-bold text-slate-600 dark:text-slate-300">على هذا الإعلان مزاد. يمكنك بدء العرض بعد انتهائه.</p>
        : !trader ? <Trader id={l.id} />
        : (
          <>
            <label className="block">
              <span className="label">سعر الفلاش (د.ل)، والسعر الآن {formatPrice(l.price)}</span>
              <input className="input" inputMode="decimal" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} aria-invalid={!!typed && !good} />
            </label>
            {typed && (good ? <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">خصم {percentOff(l.price, price as number)}%</p>
              : <p className="text-xs font-bold text-rose-600">بين {formatPrice(round(l.price * (1 - FLASH.maxOff / 100)))} و{formatPrice(round(l.price * (1 - FLASH.minOff / 100)))}</p>)}
            <PayBox price={list.prices.flash} left={planLeft(sub, "flash", now)} busy={busy} disabled={!good} label="بدء عرض الفلاش" onPay={pay} />
          </>
        )}
    </Card>
  );
}

function Auctions({ listing: l, list, sub, trader, reload, onDone }: Shop) {
  const { busy, buy } = usePurchase(reload);
  const [typed, setTyped] = useState("");
  const [hours, setHours] = useState(String(AUCTION.hours[0]));
  const now = useNow(30_000) ?? Date.now();
  const start = parseAmount(typed), good = isWholeAmount(start);
  const pay = async (cost: number | null) => {
    const r = await buy("auction", { listingId: l.id, hours: Number(hours), startPrice: start }, cost, `بدء مزاد من ${formatPrice(start)}؟`,
      "تلتزم بالبيع لأعلى مزايد. لا يتغيّر الإعلان أثناء المزاد، ولا يُلغى بعد أول مزايدة.");
    if (r) onDone({ title: "بدأ المزاد", note: `مدته ${HOURS_LABELS[hours]}. نخبرك بأول مزايدة وبالنتيجة.` });
  };
  return (
    <Card icon={Gavel} title="مزاد" note="يزايد المشترون الذين أكّدوا هواتفهم، ويتواصل معك الفائز في المحادثة. لا تحجز المنصة مالاً من المزايدين ولا تضمن إتمام البيع.">
      {l.auctionId ? <p className="text-sm font-bold text-emerald-700 dark:text-emerald-300">على هذا الإعلان مزاد الآن.</p>
        : isFlash(l, now) ? <p className="text-sm font-bold text-slate-600 dark:text-slate-300">على هذا الإعلان عرض فلاش. يمكنك بدء المزاد بعد انتهائه.</p>
        : !trader ? <Trader id={l.id} />
        : (
          <>
            <div><p className="label">المدة</p><Chips options={HOURS_LABELS} value={hours} onChange={(h) => h && setHours(h)} /></div>
            <label className="block">
              <span className="label">سعر البداية (د.ل)، وهو أقل ما تبيع به</span>
              <input className="input" inputMode="numeric" dir="ltr" value={typed} onChange={(e) => setTyped(e.target.value)} aria-invalid={!!typed && !good} />
            </label>
            {typed && !good && <p className="text-xs font-bold text-rose-600">اكتب رقماً صحيحاً بالدينار</p>}
            <PayBox price={list.prices.auction} left={planLeft(sub, "auction", now)} busy={busy} disabled={!good} label="بدء المزاد" onPay={pay} />
          </>
        )}
    </Card>
  );
}
