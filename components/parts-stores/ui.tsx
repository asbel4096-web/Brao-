"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  BadgeCheck, Car, CircleDot, Cog, Disc3, Droplet, Heart, Lightbulb, MoveVertical, Package, Settings2, Snowflake, Wrench, Zap, type LucideIcon,
} from "lucide-react";
import { tajawal } from "@/components/electronics/font";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { usePartsOpen } from "@/hooks/parts-stores/use-parts";
import type { PartsItem, PartsShop } from "@/lib/parts-stores/core";
import { cn } from "@/lib/utils";

const ICONS: Record<string, LucideIcon> = {
  engine: Cog, transmission: Settings2, brakes: Disc3, suspension: MoveVertical, electrical: Zap, lighting: Lightbulb, body: Car, cooling: Snowflake,
  filters_oils: Droplet, tires_wheels: CircleDot, other: Package,
};
export const categoryIcon = (id: string) => ICONS[id] ?? Package;

/** Every page of the section: no page here for others while it is closed. `open`: the server saw it open already. */
export function PartsGate({ children, open: known = false }: { children: ReactNode; open?: boolean }) {
  const open = usePartsOpen(known);
  if (open === null) return <Loading />;
  if (open === "failed") return <Message icon={Wrench} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (!open) notFound();
  return (
    <Suspense fallback={<Loading />}>
      <div dir="rtl" className={cn(tajawal.className, "container py-5 sm:py-8")}>{children}</div>
    </Suspense>
  );
}

const headLink =
  "inline-flex h-11 items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 text-sm font-bold text-slate-700 transition hover:border-brand-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200";
export function PartsHead({ title, back = true, heading = true }: { title: string; back?: boolean; heading?: boolean }) {
  const Title = heading ? "h1" : "p";
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        {back && <Link href="/parts/stores" className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">محلات قطع الغيار</Link>}
        <Title className="break-words text-2xl font-black text-slate-950 dark:text-white">{title}</Title>
      </div>
      <Link href="/parts/favorites" className={headLink} aria-label="القطع المفضلة"><Heart size={17} aria-hidden="true" /> المفضلة</Link>
    </div>
  );
}

const STOCK: Record<string, string> = {
  in: "text-emerald-700 dark:text-emerald-300", low: "text-amber-700 dark:text-amber-300", out: "text-rose-700 dark:text-rose-300",
};
export const stockColor = (i: Pick<PartsItem, "availability">) => STOCK[i.availability];

/** The name of a shop with the badge of approval, when everyone may see the shop. */
export const ShopName = ({ shop: s, className }: { shop: Pick<PartsShop, "name" | "visible">; className?: string }) => (
  <span className="flex min-w-0 items-center gap-1.5">
    <bdi className={cn("min-w-0 break-words", className)}>{s.name}</bdi>
    {s.visible && <BadgeCheck size={18} role="img" aria-label="محل معتمد" className="shrink-0 fill-brand-600 text-white dark:fill-brand-500" />}
  </span>
);
