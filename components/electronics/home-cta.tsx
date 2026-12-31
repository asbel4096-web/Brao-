"use client";

import Link from "next/link";
import { ChevronLeft, Smartphone } from "lucide-react";

/** The way into the section from the home page. */
export function ElectronicsCTA() {
  return (
    <section className="container py-3 sm:py-4">
      <Link href="/electronics"
        className="group flex items-center gap-3 overflow-hidden rounded-3xl bg-gradient-to-l from-brand-600 to-brand-900 p-3.5 text-white transition hover:shadow-blue">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-action-500"><Smartphone size={22} strokeWidth={2.2} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black leading-tight">سوق الإلكترونيات</span>
          <span className="block text-[11px] text-brand-100 sm:text-xs">هواتف وحواسيب وأجهزة منزلية وطاقة شمسية من الأفراد والمتاجر</span>
        </span>
        <ChevronLeft size={20} className="shrink-0 transition group-hover:-translate-x-0.5" />
      </Link>
    </section>
  );
}
