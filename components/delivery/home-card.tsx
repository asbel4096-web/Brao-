"use client";

import Link from "next/link";
import { ChevronLeft, Package } from "lucide-react";
import { useDeliveryOpen } from "@/hooks/delivery/use-delivery";
import { HOME } from "@/lib/delivery/core";

/** The way in from the home page; nothing while the section is closed for this account. */
export function DeliveryCTA() {
  if (useDeliveryOpen() !== true) return null;
  return (
    <section className="container py-3 sm:py-4">
      <Link href={HOME} className="group flex items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-l from-brand-600 to-brand-900 p-3.5 text-white transition hover:shadow-blue">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-action-600"><Package size={22} strokeWidth={2.2} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black leading-tight">توصيل براتشو</span>
          <span className="block text-[11px] text-brand-50 sm:text-xs">أرسل غرضاً أو انقل سيارة مع سائق موثّق</span>
        </span>
        <ChevronLeft size={20} className="shrink-0 transition group-hover:-translate-x-0.5" />
      </Link>
    </section>
  );
}
