"use client";

/** Plans of stores. 30 days, and nothing is charged again by itself. */
import { useState } from "react";
import Link from "next/link";
import { Check, Crown, Store as StoreIcon } from "lucide-react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useRead, useStore } from "@/hooks/electronics/use-electronics";
import { PLANS, PLAN_DAYS, planLeft, planQuote, type Subscription } from "@/lib/electronics/core";
import { PLAN_LABELS, planLines } from "@/lib/electronics/deals";
import { readPrices, type PriceList } from "@/lib/electronics/deals-client";
import { cn } from "@/lib/utils";
import { formatBC } from "@/lib/wallet/types";
import { formatDay } from "./owner-tools";
import { PayBox, usePurchase } from "./pay";
import { useSubscription } from "./promote";
import { LOAD_FAILED, Loading, Message, Retry, SectionHead } from "./ui";

export function PlansPage() {
  const { user } = useAuth();
  const store = useStore(user?.uid);
  const sub = useSubscription(user?.uid);
  const prices = useRead("prices", readPrices);
  const [kept, setKept] = useState<PriceList | null>(null);
  if (prices.value && prices.value !== kept) setKept(prices.value);
  const list = prices.value ?? kept;
  const body = () => {
    if (store.failed || sub.failed || (prices.failed && !list)) return <Message icon={StoreIcon} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
    if (!user || store.loading || sub.loading || !list) return <Loading />;
    if (!store.value?.visible) {
      return <Message icon={StoreIcon} text="الاشتراك للمتاجر المعتمدة. أنشئ متجرك أو انتظر الموافقة عليه." action={<Link href="/electronics/my-store" className="btn-primary">متجري</Link>} />;
    }
    return <Plans sub={sub.value} list={list} reload={prices.retry} />;
  };
  return <><SectionHead title="اشتراك المتجر" />{body()}</>;
}

function Plans({ sub, list, reload }: { sub: Subscription | null; list: PriceList; reload: () => void }) {
  const toast = useToast();
  const { busy, buy } = usePurchase(reload);
  const now = Date.now(), running = sub !== null && sub.until > now ? sub : null;
  const pay = async (plan: string, price: number, renew: boolean) => {
    const r = await buy("plan", { plan }, price, `${PLAN_LABELS[plan]}: ${PLAN_DAYS} يوماً`, renew ? "تُضاف المدة إلى ما بقي من اشتراكك." : "لا يتجدد الاشتراك من نفسه.");
    if (r) toast.success(`${PLAN_LABELS[plan]} يعمل حتى ${formatDay(r.until ?? now)}`);
  };
  return (
    <div className="space-y-6">
      {running && (
        <section className="card space-y-2 p-5">
          <p className="flex items-center gap-2 text-lg font-black text-slate-950 dark:text-white"><Crown size={20} className="text-action-600" /> {PLAN_LABELS[running.plan]}</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">حتى {formatDay(running.until)}. لا يتجدد من نفسه.</p>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            بقي مجاناً في هذه المدة: تمييز {planLeft(running, "featured", now)}، فلاش {planLeft(running, "flash", now)}{PLANS[running.plan].auction > 0 && `، مزاد ${planLeft(running, "auction", now)}`}
          </p>
        </section>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {Object.keys(PLANS).map((plan) => {
          const q = planQuote(sub, plan, list.prices, now);
          return (
            <section key={plan} className={cn("card flex flex-col gap-4 p-5", plan === "gold" && "border-action-400 dark:border-action-600")}>
              <div>
                <h2 className="text-xl font-black text-slate-950 dark:text-white">{PLAN_LABELS[plan]}</h2>
                <p className="text-sm text-slate-600 dark:text-slate-300">{formatBC(list.prices[plan as "silver" | "gold"])} لكل {PLAN_DAYS} يوماً</p>
              </div>
              <ul className="flex-1 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                {planLines(plan).map((x) => <li key={x} className="flex gap-2"><Check size={17} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" /> {x}</li>)}
              </ul>
              {!q.ok ? (
                <p className="text-sm font-bold text-slate-600 dark:text-slate-300">
                  {q.reason === "lower" ? "يمكنك اختياره بعد انتهاء اشتراكك الذهبي." : `يمكنك التجديد حين يبقى ${PLAN_DAYS} يوماً أو أقل.`}
                </p>
              ) : (
                <>
                  {q.kind === "upgrade" && <p className="text-sm text-slate-600 dark:text-slate-300">تُخصم من السعر {formatBC(q.credit)} قيمة أيامك الباقية من الفضي، وتبدأ {PLAN_DAYS} يوماً جديدة.</p>}
                  <PayBox price={q.price} busy={busy} label={q.kind === "renew" ? "تجديد" : q.kind === "upgrade" ? "ترقية" : "اشتراك"} onPay={(p) => p !== null && pay(plan, p, q.kind === "renew")} />
                </>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}
