"use client";

import { Suspense, type ReactNode } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Package, Package2, Truck } from "lucide-react";
import { tajawal } from "@/components/electronics/font";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { useAuth } from "@/contexts/AuthContext";
import { useDeliveryOpen, useMine } from "@/hooks/delivery/use-delivery";
import { HOME, isLate, isActive, mayEnter, statusLabel, type Order } from "@/lib/delivery/core";
import { cn } from "@/lib/utils";

export const categoryIcon = (id: string) => (id === "vehicle_transport" ? Truck : id === "medium_cargo" ? Package2 : Package);

/** Every page of the section but the public link: no page here for others while it is closed, except to follow an order that was made. */
export function DeliveryGate({ page = "new", children }: { page?: "new" | "home" | "order"; children: ReactNode }) {
  const open = useDeliveryOpen(), { user } = useAuth();
  const asked = page === "home" && open === false && !!user, mine = useMine(asked ? user.uid : undefined); // not asked stays "loading"
  if (page === "order") return <Suspense fallback={<Loading />}><Page>{children}</Page></Suspense>;
  if (open === null || (asked && mine.loading)) return <Loading />;
  if (open === "failed" || (asked && mine.failed)) return <Message icon={Package} text={LOAD_FAILED} action={<Retry onClick={() => window.location.reload()} />} />;
  if (!mayEnter(open, page, mine.value)) notFound();
  return <Suspense fallback={<Loading />}><Page>{children}</Page></Suspense>;
}
export const Page = ({ children }: { children: ReactNode }) => (
  <div dir="rtl" className={cn(tajawal.className, "container py-5 sm:py-8")}><div className="mx-auto max-w-3xl">{children}</div></div>
);
export const Head = ({ title, back = true }: { title: string; back?: boolean }) => (
  <div className="mb-5">
    {back && <Link href={HOME} className="text-xs font-bold text-brand-700 hover:underline dark:text-brand-300">توصيل براتشو</Link>}
    <h1 className="break-words text-2xl font-black text-slate-950 dark:text-white">{title}</h1>
  </div>
);
export const Card = ({ title, children, className }: { title?: string; children: ReactNode; className?: string }) => (
  <section className={cn("card space-y-4 p-4 sm:p-5", className)}>
    {title && <h2 className="text-lg font-black text-slate-950 dark:text-white">{title}</h2>}
    {children}
  </section>
);

const COLORS: Record<string, string> = {
  pending: "bg-action-50 text-action-700 dark:bg-action-700/25 dark:text-action-200",
  delivered: "bg-emerald-50 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200",
  cancelled: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200",
  late: "bg-rose-50 text-rose-700 dark:bg-rose-900/40 dark:text-rose-200",
};
export function StatusChip({ order: o, now }: { order: Pick<Order, "status" | "returning" | "dueAt">; now: number }) {
  const color = (isLate(o, now) && COLORS.late) || (isActive(o) ? "bg-brand-50 text-brand-700 dark:bg-brand-900/50 dark:text-brand-100" : COLORS[o.status]);
  return <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-bold", color)}>{statusLabel(o)}</span>;
}
/** A time of day, as 14:05. */
export const clock = (ms: number) => new Date(ms).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
