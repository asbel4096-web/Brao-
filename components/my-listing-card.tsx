"use client";

import Link from "next/link";
import Image from "next/image";
import {
  Edit2,
  Trash2,
  Eye,
  Calendar,
  MapPin,
  AlertCircle,
  CheckCircle2,
  Clock,
  Loader2,
  Sparkles,
  ShieldX,
  CirclePause,
  Archive,
  Info,
} from "lucide-react";
import type { Listing, ListingStatus } from "@/lib/types";
import { formatPrice, isListingFeatured, timeAgo } from "@/lib/utils";
import { BoostButton } from "@/components/wallet/boost-button";
import { ListingExpiryBar } from "@/components/listing-expiry-bar";

const FALLBACK = "/icons/car-card.svg";

/** الحالة الحالية لطلب التمييز لهذا الإعلان. */
export type FeaturedState =
  | { kind: "none" }
  | { kind: "pending" }
  | { kind: "approved"; until: Date };

interface MyListingCardProps {
  listing: Listing;
  onDelete: (id: string) => void;
  /** طلب التمييز للإعلان - يُحدَّد من الـparent. */
  featuredState?: FeaturedState;
  /** طلب التمييز - يُستدعى عند الضغط على زر "اطلب تمييز". */
  onRequestFeatured?: (id: string) => Promise<void> | void;
  /** هل عملية طلب التمييز جارية الآن لهذا الإعلان؟ */
  requestingFeatured?: boolean;
}

const STATUS_CONFIG = {
  approved: {
    label: "معتمد",
    icon: CheckCircle2,
    badgeClass: "bg-emerald-500/95 text-white border-emerald-400",
    pillClass: "bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-900/30 dark:text-emerald-300 dark:border-emerald-800",
  },
  pending: {
    label: "قيد المراجعة",
    icon: Clock,
    badgeClass: "bg-amber-500/95 text-white border-amber-400",
    pillClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  },
  rejected: {
    label: "مرفوض",
    icon: AlertCircle,
    badgeClass: "bg-rose-500/95 text-white border-rose-400",
    pillClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  },
  draft: {
    label: "مسودة",
    icon: Clock,
    badgeClass: "bg-slate-500/95 text-white border-slate-400",
    pillClass: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/30 dark:text-slate-300 dark:border-slate-800",
  },
  // 2026-11-21: «إدارة المحتوى» — كانت هذه الحالات تظهر خطأً «قيد المراجعة».
  removed: {
    label: "محذوف من الإدارة",
    icon: ShieldX,
    badgeClass: "bg-rose-600/95 text-white border-rose-500",
    pillClass: "bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-900/30 dark:text-rose-300 dark:border-rose-800",
  },
  paused: {
    label: "موقوف مؤقتاً",
    icon: CirclePause,
    badgeClass: "bg-amber-500/95 text-white border-amber-400",
    pillClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  },
  archived: {
    label: "مؤرشف",
    icon: Archive,
    badgeClass: "bg-slate-500/95 text-white border-slate-400",
    pillClass: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/30 dark:text-slate-300 dark:border-slate-800",
  },
  // 2026-12-20 (العقد المشترك): حالات يكتبها التطبيق/الخادم وكانت تظهر خطأً «قيد المراجعة».
  changesRequested: {
    label: "مطلوب تعديل",
    icon: AlertCircle,
    badgeClass: "bg-amber-500/95 text-white border-amber-400",
    pillClass: "bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-900/30 dark:text-amber-300 dark:border-amber-800",
  },
  expired: {
    label: "منتهي",
    icon: Archive,
    badgeClass: "bg-slate-500/95 text-white border-slate-400",
    pillClass: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/30 dark:text-slate-300 dark:border-slate-800",
  },
  quota_hold: {
    label: "معلّق: الحصة ممتلئة",
    icon: CirclePause,
    badgeClass: "bg-slate-600/95 text-white border-slate-500",
    pillClass: "bg-slate-50 text-slate-700 border-slate-200 dark:bg-slate-900/30 dark:text-slate-300 dark:border-slate-800",
  },
} as const satisfies Record<ListingStatus, unknown>;

export function MyListingCard({
  listing,
  onDelete,
  featuredState,
  onRequestFeatured,
  requestingFeatured,
}: MyListingCardProps) {
  const img = listing.images?.[0] || FALLBACK;
  const isFallback = !listing.images?.length;
  // حالة «إدارة المحتوى» تتقدّم على الحالة المخزّنة (المصدر: moderation.state).
  const modState = listing.moderation?.state ?? null;
  const statusKey = modState ?? listing.status;
  const status = STATUS_CONFIG[statusKey as keyof typeof STATUS_CONFIG] ?? STATUS_CONFIG.pending;
  const StatusIcon = status.icon;
  const modWhy = [listing.moderation?.reason, listing.moderation?.note].filter(Boolean).join(" — ");

  return (
    <article
      className="
        group flex h-full flex-col overflow-hidden
        rounded-3xl border border-slate-200/80 bg-white
        shadow-card transition-all
        hover:-translate-y-0.5 hover:shadow-blue
        dark:border-slate-700/80 dark:bg-slate-900
      "
    >
      {/* الصورة */}
      <div className="relative aspect-[4/3] overflow-hidden bg-slate-100 dark:bg-slate-800">
        <Image
          src={img}
          alt={listing.title}
          fill
          sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
          loading="lazy"
          className={
            isFallback
              ? "object-contain p-10 opacity-50"
              : "object-cover transition duration-500 group-hover:scale-105"
          }
        />

        {/* تظليل تدريجي علوي */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-black/30 to-transparent"
        />

        {/* شارة الحالة */}
        <span
          className={`absolute right-3 top-3 inline-flex items-center gap-1 rounded-full border px-3 py-1 text-[11px] font-black backdrop-blur-md ${status.badgeClass}`}
        >
          <StatusIcon size={12} />
          {status.label}
        </span>

        {/* السعر */}
        <div className="absolute bottom-3 left-3 rounded-2xl border border-white/20 bg-brand-700/90 px-3 py-1.5 shadow-blue backdrop-blur-md">
          <span className="text-sm font-black text-white">
            {formatPrice(listing.price)}
          </span>
        </div>
      </div>

      {/* محتوى البطاقة */}
      <div className="flex flex-1 flex-col p-4">
        {/* القسم */}
        <div className="mb-2 flex items-center justify-between gap-2">
          <span className="badge truncate">{listing.category}</span>
          <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <Eye size={11} /> {listing.views || 0}
          </span>
        </div>

        {/* العنوان */}
        <h3 className="line-clamp-2 min-h-[2.75rem] text-base font-black leading-snug text-slate-950 dark:text-white">
          {listing.title}
        </h3>

        {/* الموقع والوقت */}
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1">
            <MapPin size={12} className="text-brand-700/70 dark:text-brand-300/70" />
            {listing.city}
          </span>
          <span className="inline-flex items-center gap-1">
            <Calendar size={12} className="text-brand-700/70 dark:text-brand-300/70" />
            {timeAgo(listing.createdAt)}
          </span>
        </div>

        {/* قرار الإدارة (محذوف/موقوف) + السبب */}
        {modState && (
          <div
            className={`mt-3 rounded-2xl border px-3 py-2 text-xs leading-relaxed ${status.pillClass}`}
          >
            <div className="flex items-start gap-2">
              <Info size={14} className="mt-0.5 shrink-0" />
              <span>
                <span className="font-black">
                  {modState === "removed" ? "حذفت الإدارة هذا الإعلان" : "أوقفت الإدارة هذا الإعلان مؤقتاً"}
                </span>
                {modWhy ? <> — السبب: {modWhy}</> : null}
              </span>
            </div>
            <Link
              href={`/moderation/listing/${listing.id}`}
              className="mt-1.5 inline-flex font-black underline underline-offset-2"
            >
              تفاصيل القرار والتواصل مع الدعم
            </Link>
          </div>
        )}

        {/* سبب الرفض */}
        {listing.status === "rejected" && listing.rejectionReason && (
          <div
            className={`mt-3 inline-flex items-start gap-2 rounded-2xl border px-3 py-2 text-xs leading-relaxed ${status.pillClass}`}
          >
            <AlertCircle size={14} className="mt-0.5 shrink-0" />
            <span>
              <span className="font-black">سبب الرفض:</span> {listing.rejectionReason}
            </span>
          </div>
        )}

        {/* ============== شريط تمييز الإعلان ==============
            يظهر فقط للإعلانات المعتمدة. ثلاث حالات:
            1) مميز حالياً: عرض المدة المتبقية بلون البرند.
            2) طلب pending: زر معطّل "في انتظار الموافقة".
            3) لا شيء (أو مرفوض سابقاً): زر "اطلب تمييز" فعّال.
        */}
        {listing.status === "approved" && onRequestFeatured && (
          <FeaturedActionBar
            listing={listing}
            state={featuredState || { kind: "none" }}
            busy={!!requestingFeatured}
            onRequest={() => onRequestFeatured(listing.id)}
          />
        )}

        {/* F02: مدة الإعلان (60 يوماً) وتجديده — لا يُعرض لإعلان تحت قرار الإدارة. */}
        {!modState && <ListingExpiryBar listing={listing} />}

        {/* زر التعزيز (Wallet/Boosts) - يظهر فقط للمعتمدة + flag مفعَّل */}
        {listing.status === "approved" && (listing as any).ownerId && (
          <div className="mt-3 flex justify-end">
            <BoostButton
              listingId={listing.id}
              listingTitle={listing.title || ""}
              listingOwnerId={(listing as any).ownerId}
              listingStatus={listing.status}
              listingBoostFields={{
                boostedUntil: (listing as any).boostedUntil,
                featured: (listing as any).featured,
                featuredUntil: (listing as any).featuredUntil,
                vipUntil: (listing as any).vipUntil,
                urgentUntil: (listing as any).urgentUntil,
                bumpedAt: (listing as any).bumpedAt,
                bumpCount: (listing as any).bumpCount,
              }}
            />
          </div>
        )}

        {/* أزرار الإجراءات */}
        <div className="mt-3 grid grid-cols-3 gap-2 pt-1">
          <Link
            href={`/listings/${listing.id}`}
            className="btn-secondary !py-2 !px-2 !text-xs"
            aria-label="عرض التفاصيل"
          >
            <Eye size={14} />
            <span>عرض</span>
          </Link>
          {modState ? (
            // إعلان تحت الإدارة لا يُعدَّل (القواعد ترفض) — نعرض القرار بدل التعديل.
            <Link
              href={`/moderation/listing/${listing.id}`}
              className="btn-primary !py-2 !px-2 !text-xs"
              aria-label="تفاصيل قرار الإدارة"
            >
              <Info size={14} />
              <span>القرار</span>
            </Link>
          ) : (
            <Link
              href={`/my-listings/${listing.id}/edit`}
              className="btn-primary !py-2 !px-2 !text-xs"
              aria-label="تعديل"
            >
              <Edit2 size={14} />
              <span>تعديل</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => onDelete(listing.id)}
            className="btn-danger !py-2 !px-2 !text-xs"
            aria-label="حذف"
          >
            <Trash2 size={14} />
            <span>حذف</span>
          </button>
        </div>
      </div>
    </article>
  );
}

/* ============================================================
 * FeaturedActionBar - شريط طلب التمييز ضمن البطاقة.
 * ============================================================ */
function FeaturedActionBar({
  listing,
  state,
  busy,
  onRequest,
}: {
  listing: Listing;
  state: FeaturedState;
  busy: boolean;
  onRequest: () => void;
}) {
  // إذا الإعلان مميز حالياً (live featured) - عرض المعلومات.
  if (isListingFeatured(listing) || state.kind === "approved") {
    const until =
      state.kind === "approved"
        ? state.until
        : listing.featuredUntil
          ? (listing.featuredUntil as any).toDate
            ? (listing.featuredUntil as any).toDate()
            : new Date(listing.featuredUntil as any)
          : null;
    const untilText = until
      ? until.toLocaleDateString("ar-LY", {
          day: "numeric",
          month: "long",
        })
      : "";
    return (
      <div
        className="
          mt-3 flex items-center gap-2 rounded-2xl border border-action-200
          bg-action-50 px-3 py-2 text-xs font-black text-action-700
          dark:border-action-800/40 dark:bg-action-900/20 dark:text-action-300
        "
      >
        <Sparkles size={14} className="shrink-0" />
        <span className="flex-1">
          مميَّز{untilText ? ` حتى ${untilText}` : ""}
        </span>
      </div>
    );
  }

  // إذا طلب pending - زر معطّل.
  if (state.kind === "pending") {
    return (
      <div
        className="
          mt-3 inline-flex w-full items-center justify-center gap-1.5
          rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2
          text-xs font-black text-amber-700
          dark:border-amber-800/40 dark:bg-amber-900/20 dark:text-amber-300
        "
      >
        <Clock size={14} className="shrink-0" />
        <span>في انتظار الموافقة</span>
      </div>
    );
  }

  // الحالة الافتراضية - زر فعّال.
  return (
    <button
      type="button"
      onClick={onRequest}
      disabled={busy}
      className="
        mt-3 inline-flex w-full items-center justify-center gap-1.5
        rounded-2xl border border-action-300 bg-action-50 px-3 py-2
        text-xs font-black text-action-700 transition
        active:scale-[0.98] hover:bg-action-100
        disabled:opacity-60
        dark:border-action-800/40 dark:bg-action-900/20 dark:text-action-300
        dark:hover:bg-action-900/30
      "
    >
      {busy ? (
        <Loader2 size={14} className="animate-spin" />
      ) : (
        <Sparkles size={14} />
      )}
      <span>{busy ? "جارٍ الإرسال..." : "اطلب تمييز الإعلان"}</span>
    </button>
  );
}
