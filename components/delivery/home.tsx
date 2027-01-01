"use client";

import Link from "next/link";
import { Bike, Package, Plus } from "lucide-react";
import { Block, LOAD_FAILED, LinkTile, Loading, Message, Retry } from "@/components/electronics/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useDeliveryOpen, useMine } from "@/hooks/delivery/use-delivery";
import { useNow } from "@/hooks/electronics/use-electronics";
import { orderPath, type Order } from "@/lib/delivery/core";
import { formatPrice, timeAgo } from "@/lib/utils";
import { StatusChip, categoryIcon } from "./ui";

/** «توصيل براتشو»: ask for a delivery, and the orders of this account. */
export function DeliveryHome() {
  const { user } = useAuth();
  const open = useDeliveryOpen() === true, mine = useMine(user?.uid), now = useNow(60_000) ?? 0;
  return (
    <div className="space-y-6">
      <section className="rounded-3xl bg-gradient-to-l from-brand-600 to-brand-900 p-5 text-white sm:p-7">
        <h1 className="text-2xl font-black">أرسل غرضك مع سائق موثّق</h1>
        <p className="mt-2 max-w-lg text-sm leading-7 text-brand-50">حدّد الاستلام والتسليم والسعر، وتابع السائق على الخريطة. يُسلَّم الغرض بصورة ورمز.</p>
        {open && <Link href="/delivery/new" className="mt-4 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl bg-action-700 px-6 text-sm font-black text-white transition hover:bg-action-600 sm:w-auto"><Plus size={19} aria-hidden="true" /> اطلب توصيل</Link>}
      </section>
      {open && <LinkTile href="/delivery/driver" icon={Bike} title="اعمل سائقاً معنا" note="سجّل مركبتك واستقبل الطلبات القريبة من تطبيق براتشو" />}
      <Block title="توصيلاتي">
        {mine.failed ? <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} /> : mine.loading ? <Loading />
          : !mine.value?.length ? <Message icon={Package} text="لم تطلب توصيلاً بعد" />
          : <ul className="space-y-3">{mine.value.map((o) => <li key={o.id}><OrderTile order={o} now={now} href={orderPath(o.id)} /></li>)}</ul>}
      </Block>
    </div>
  );
}

export function OrderTile({ order: o, now, href, note }: { order: Order; now: number; href: string; note?: string }) {
  const Icon = categoryIcon(o.category);
  return (
    <Link href={href} className="card flex items-start gap-3 p-4 transition hover:border-brand-300">
      <Icon size={24} className="mt-0.5 shrink-0 text-brand-700 dark:text-brand-300" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <bdi className="block truncate font-black text-slate-900 dark:text-white">{o.description}</bdi>
        <span className="block text-sm text-slate-600 dark:text-slate-300">{o.pickup.city} ← {o.dropoff.city}</span>
        <span className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <StatusChip order={o} now={now} />
          <b className="text-sm text-brand-700 dark:text-brand-200">{formatPrice(o.price)}</b>
          <span className="text-xs text-slate-600 dark:text-slate-300">{timeAgo(o.createdAt)}</span>
        </span>
        {note && <span className="mt-2 block break-words text-sm font-bold text-rose-700 dark:text-rose-300">{note}</span>}
      </span>
    </Link>
  );
}
