"use client";

import Link from "next/link";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  collection, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc,
} from "firebase/firestore";
import { CheckCircle, XCircle, Trash2, ExternalLink, X, ThumbsUp, MessageSquare, Eye, Gavel, HelpCircle } from "lucide-react";
import { Photo } from "@/components/listing-images/photo";
import { auth, db } from "@/lib/firebase";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/components/confirm-dialog";
import { formatPrice, timeAgo } from "@/lib/utils";
import { categories, resolveCategoryName } from "@/lib/categories";
import {
  NO_SUBCATEGORY,
  filterBySubcategory,
  subcategoriesOf,
  subcategoryDisplayName,
} from "@/lib/subcategories";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { ListingInfoDialog } from "@/components/admin/modules/whatsapp/listing-info-dialog";
import { ModerationActionDialog } from "@/components/admin/modules/content/moderation-action-dialog";
import {
  MODERATED_LOCK_MESSAGE,
  contentAdminHref,
  isPaidContent,
  isPermissionDenied,
  parseModeration,
} from "@/lib/moderation/content";

function AdminListingsPageContent() {
  // ?id= shows one listing (opened from its admin notification).
  const onlyId = useSearchParams().get("id");
  const toast = useToast();
  const confirm = useConfirm();
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<"pending" | "approved" | "rejected" | "all">("pending");
  const [catFilter, setCatFilter] = useState("");
  const [subFilter, setSubFilter] = useState("");
  const [rejectingItem, setRejectingItem] = useState<any | null>(null);
  const [infoItem, setInfoItem] = useState<any | null>(null);
  // 2026-11-21: «حذف (قابل للاستعادة)» مع السبب عبر moderateContent.
  const [moderatingItem, setModeratingItem] = useState<any | null>(null);
  const { can } = useAdminRole();
  const canModerate = can("listings.approve");

  useEffect(() => {
    const q = query(collection(db, "listings"), orderBy("createdAt", "desc"));
    const unsub = onSnapshot(q, (snap) => {
      setItems(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
    return () => unsub();
  }, []);

  const byStatus = filter === "all" ? items : items.filter((i) => i.status === filter);
  const byCategory = catFilter ? byStatus.filter((i) => resolveCategoryName(i.category) === catFilter) : byStatus;
  const subOptions = catFilter ? subcategoriesOf(catFilter) : [];
  const filtered = onlyId
    ? items.filter((i) => i.id === onlyId)
    : subOptions.length > 0 ? filterBySubcategory(byCategory, subFilter) : byCategory;

  const counts = {
    all: items.length,
    pending: items.filter((i) => i.status === "pending").length,
    approved: items.filter((i) => i.status === "approved").length,
    rejected: items.filter((i) => i.status === "rejected").length,
  };

  // The seller is notified by the onListingStatus Cloud Function (it covers the app too, with the reason).
  const approve = async (it: any) => {
    try {
      await updateDoc(doc(db, "listings", it.id), {
        status: "approved",
        rejectionReason: "",
        updatedAt: serverTimestamp(),
      });
      if (it.ownerId) {
        // محاولة صرف مكافأة الإحالة (لو المُعلِن لديه referredBy ولم يقبض بعد).
        // الـAPI idempotent + يفحص كل الشروط داخلياً، فحتى لو استُدعي
        // عدة مرات لا يُسبّب مشكلة. الفشل هنا silent (لا يؤثر على
        // الاعتماد نفسه).
        try {
          const idToken = await auth.currentUser?.getIdToken();
          await fetch("/api/wallet/referrals/claim", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${idToken || ""}`,
            },
            body: JSON.stringify({
              listingId: it.id,
              uid: it.ownerId,
            }),
          });
        } catch {
          /* تجاهل - لا يفشل الاعتماد بسبب مكافأة */
        }
      }
      toast.success("تم اعتماد الإعلان.");
    } catch (e: any) {
      toast.error(isPermissionDenied(e) ? MODERATED_LOCK_MESSAGE : e?.message || "تعذّر اعتماد الإعلان.");
    }
  };

  const submitRejection = async (it: any, reason: string) => {
    try {
      await updateDoc(doc(db, "listings", it.id), {
        status: "rejected",
        rejectionReason: reason || "",
        updatedAt: serverTimestamp(),
      });
      toast.success("تم رفض الإعلان.");
      setRejectingItem(null);
    } catch (e: any) {
      toast.error(isPermissionDenied(e) ? MODERATED_LOCK_MESSAGE : e?.message || "تعذّر رفض الإعلان.");
    }
  };

  const remove = async (it: any) => {
    const ok = await confirm({
      title: "حذف الإعلان نهائياً؟",
      message: `سيتم حذف "${it.title}" بشكل دائم. لا يمكن التراجع عن هذا الإجراء.`,
      confirmLabel: "حذف نهائي",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteDoc(doc(db, "listings", it.id));
      toast.success("تم حذف الإعلان.");
    } catch (e: any) {
      toast.error(e?.message || "تعذّر حذف الإعلان.");
    }
  };

  const resetLikes = async (it: any) => {
    const ok = await confirm({
      title: "حذف كل الإعجابات؟",
      message: `سيتم حذف جميع إعجابات "${it.title}" وتصفير العدّاد. لا يمكن التراجع.`,
      confirmLabel: "حذف الإعجابات",
      tone: "danger",
    });
    if (!ok) return;
    try {
      const idToken = await auth.currentUser?.getIdToken();
      const res = await fetch("/api/admin/engagement/reset", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${idToken || ""}`,
        },
        body: JSON.stringify({ type: "likes", id: it.id }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "فشل التنفيذ");
      toast.success(`تم حذف ${data.removed} إعجاب.`);
    } catch (e: any) {
      toast.error(e?.message || "تعذّر حذف الإعجابات.");
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="section-title">مراجعة الإعلانات</h1>
        <p className="section-subtitle">اعتمد، ارفض، أو احذف الإعلانات.</p>
      </div>

      {onlyId && (
        <Link href="/admin/listings" className="btn-secondary inline-flex">عرض كل الإعلانات</Link>
      )}

      <div className={onlyId ? "hidden" : "flex gap-2 overflow-x-auto no-scrollbar pb-1"}>
        {([
          { key: "pending", label: "معلّقة" },
          { key: "approved", label: "معتمدة" },
          { key: "rejected", label: "مرفوضة" },
          { key: "all", label: "الكل" },
        ] as const).map((t) => (
          <button
            key={t.key}
            onClick={() => setFilter(t.key)}
            className={`shrink-0 inline-flex items-center gap-2 rounded-2xl px-4 py-2 text-sm font-bold transition ${
              filter === t.key
                ? "bg-brand-700 text-white shadow-blue"
                : "border border-slate-200 bg-white text-slate-700 hover:border-brand-300 dark:bg-slate-900 dark:text-slate-200 dark:border-slate-700"
            }`}
          >
            {t.label}
            <span
              className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[10px] font-black ${
                filter === t.key
                  ? "bg-white/20 text-white"
                  : "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200"
              }`}
            >
              {counts[t.key]}
            </span>
          </button>
        ))}
      </div>

      <div className={onlyId ? "hidden" : "flex flex-wrap gap-2"}>
        <select
          value={catFilter}
          onChange={(e) => {
            setCatFilter(e.target.value);
            setSubFilter("");
          }}
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          aria-label="القسم"
        >
          <option value="">كل الأقسام</option>
          {categories.map((c) => (
            <option key={c.slug} value={c.name}>{c.name}</option>
          ))}
        </select>
        {subOptions.length > 0 && (
          <select
            value={subFilter}
            onChange={(e) => setSubFilter(e.target.value)}
            className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            aria-label="القسم الفرعي"
          >
            <option value="">الكل</option>
            <option value={NO_SUBCATEGORY}>بدون فئة فرعية</option>
            {subOptions.map((s) => (
              <option key={s.slug} value={s.slug}>{s.name}</option>
            ))}
          </select>
        )}
      </div>

      {loading ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-32" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card p-8 text-center text-slate-500">لا توجد عناصر.</div>
      ) : (
        <div className="space-y-3">
          {filtered.map((it) => {
            // 2026-11-21: تحت «إدارة المحتوى» (محذوف/موقوف) — القواعد ترفض تغيير الحالة من هنا.
            const mod = parseModeration(it.moderation);
            const modState = mod?.state ?? null;
            return (
            <div key={it.id} className="card p-4 sm:p-5">
              <div className="flex flex-col gap-4 lg:flex-row">
                <Photo
                  src={it.images?.[0] || "/icons/car-card.svg"}
                  size="(max-width: 640px) 100vw, 192px"
                  alt={it.title}
                  className="h-28 w-full rounded-2xl object-cover bg-slate-100 sm:w-40 lg:w-48"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-black dark:text-white">{it.title}</h3>
                    <span className={
                      modState === "removed" ? "badge-status-rejected" :
                      modState === "paused" ? "badge-status-pending" :
                      it.status === "approved" ? "badge-status-approved" :
                      it.status === "rejected" ? "badge-status-rejected" :
                      "badge-status-pending"
                    }>
                      {modState === "removed" ? "محذوف (إدارة المحتوى)" :
                       modState === "paused" ? "موقوف مؤقتاً" :
                       it.status === "approved" ? "معتمد" : it.status === "rejected" ? "مرفوض" :
                       it.status === "archived" ? "مؤرشف" : "معلّق"}
                    </span>
                  </div>
                  {modState && (
                    <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                      {modState === "removed" ? "حذفته الإدارة" : "أوقفته الإدارة مؤقتاً"} — السبب: {mod?.reason || "—"}
                      {mod?.note ? ` — ${mod.note}` : ""}. الاستعادة/الاستئناف من «إدارة المحتوى».
                    </p>
                  )}
                  <p className="mt-1 text-sm text-slate-500">
                    {it.city} • {it.category}{subcategoryDisplayName(it.category, it.subcategory) ? ` › ${subcategoryDisplayName(it.category, it.subcategory)}` : ""} • {it.sellerName} • {timeAgo(it.createdAt)}
                  </p>
                  <p className="mt-1 text-sm font-black text-brand-700 dark:text-brand-300">
                    {formatPrice(it.price)}
                  </p>
                  <div className="mt-1.5 flex flex-wrap gap-3 text-xs text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <ThumbsUp size={12} className="text-[#1877F2]" />
                      {it.likesCount || 0} إعجاب
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <MessageSquare size={12} />
                      {it.commentsCount || 0} تعليق
                    </span>
                    {typeof it.viewsCount === "number" && (
                      <span className="inline-flex items-center gap-1">
                        <Eye size={12} />
                        {it.viewsCount} مشاهدة
                      </span>
                    )}
                  </div>
                  {it.rejectionReason && (
                    <p className="mt-2 rounded-xl bg-rose-50 px-3 py-2 text-xs text-rose-700 dark:bg-rose-900/30 dark:text-rose-300">
                      سبب الرفض السابق: {it.rejectionReason}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Link
                      href={`/listings/${it.id}`}
                      target="_blank"
                      className="btn-ghost !px-3 !py-2 !text-xs"
                    >
                      <ExternalLink size={12} /> معاينة
                    </Link>
                    {!modState && it.status !== "approved" && (
                      <button onClick={() => approve(it)} className="btn-success !py-2 !px-3 !text-xs">
                        <CheckCircle size={14} /> اعتماد
                      </button>
                    )}
                    {!modState && it.status !== "rejected" && (
                      <button
                        onClick={() => setRejectingItem(it)}
                        className="btn-secondary !py-2 !px-3 !text-xs !border-amber-300 !text-amber-700"
                      >
                        <XCircle size={14} /> رفض
                      </button>
                    )}
                    {canModerate && !modState && it.status === "pending" && (
                      <button onClick={() => setInfoItem(it)} className="btn-secondary !py-2 !px-3 !text-xs">
                        <HelpCircle size={14} /> طلب معلومات
                      </button>
                    )}
                    {canModerate && modState !== "removed" && (
                      <button
                        onClick={() => setModeratingItem(it)}
                        className="btn-danger !py-2 !px-3 !text-xs"
                        title="يختفي الإعلان مع السبب ويُبلَّغ صاحبه — قابل للاستعادة"
                      >
                        <Trash2 size={14} /> حذف (قابل للاستعادة)
                      </button>
                    )}
                    {canModerate && (
                      <Link
                        href={contentAdminHref("listing", it.id)}
                        className="btn-secondary !py-2 !px-3 !text-xs"
                      >
                        <Gavel size={13} /> إدارة المحتوى
                      </Link>
                    )}
                    <button
                      onClick={() => remove(it)}
                      className="btn-secondary !py-2 !px-3 !text-xs !border-rose-300 !text-rose-700"
                    >
                      <Trash2 size={14} /> حذف نهائي
                    </button>
                    {(it.likesCount || 0) > 0 && (
                      <button
                        onClick={() => resetLikes(it)}
                        className="btn-secondary !py-2 !px-3 !text-xs !border-rose-300 !text-rose-700"
                      >
                        <ThumbsUp size={13} /> حذف الإعجابات
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
            );
          })}
        </div>
      )}

      {rejectingItem && (
        <RejectDialog
          item={rejectingItem}
          onClose={() => setRejectingItem(null)}
          onSubmit={submitRejection}
        />
      )}

      {infoItem && <ListingInfoDialog listing={infoItem} onClose={() => setInfoItem(null)} />}

      {moderatingItem && (
        <ModerationActionDialog
          target={{
            type: "listing",
            id: moderatingItem.id,
            title: moderatingItem.title || "إعلان",
            paid: isPaidContent("listing", moderatingItem),
          }}
          action="remove"
          onClose={() => setModeratingItem(null)}
          // القائمة لحظية (onSnapshot) فتتحدّث الحالة تلقائياً.
          onDone={() => setModeratingItem(null)}
        />
      )}
    </div>
  );
}

function RejectDialog({
  item,
  onClose,
  onSubmit,
}: {
  item: any;
  onClose: () => void;
  onSubmit: (item: any, reason: string) => void | Promise<void>;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  const handle = async () => {
    setBusy(true);
    try {
      await onSubmit(item, reason.trim());
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[110] flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="
          w-full max-w-md overflow-hidden
          rounded-t-3xl border border-slate-200 bg-white shadow-2xl
          animate-slide-up
          dark:border-slate-700 dark:bg-slate-900
          sm:rounded-3xl
        "
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 p-5 dark:border-slate-800">
          <div>
            <h3 className="text-lg font-black text-slate-900 dark:text-white">
              رفض الإعلان
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {item.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800"
            aria-label="إغلاق"
          >
            <X size={18} />
          </button>
        </div>

        <div className="p-5">
          <label className="label">سبب الرفض (اختياري)</label>
          <textarea
            className="input min-h-[100px] resize-y"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="مثال: الصور غير واضحة، السعر مبالغ فيه..."
            maxLength={300}
            autoFocus
          />
          <p className="mt-2 text-xs text-slate-500">
            سيظهر هذا السبب لصاحب الإعلان لتعديله.
          </p>

          <div className="mt-5 grid grid-cols-2 gap-3">
            <button onClick={onClose} className="btn-secondary" disabled={busy}>
              إلغاء
            </button>
            <button
              onClick={handle}
              disabled={busy}
              className="btn-action !bg-rose-600 hover:!bg-rose-700"
            >
              {busy ? "جارٍ الرفض..." : "تأكيد الرفض"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// W0 security: per-page permission (the admin layout only checks "is staff").
export default function AdminListingsPage() {
  return (
    <AdminPermissionGate permission="listings.view" label="إدارة الإعلانات">
      <Suspense>
        <AdminListingsPageContent />
      </Suspense>
    </AdminPermissionGate>
  );
}
