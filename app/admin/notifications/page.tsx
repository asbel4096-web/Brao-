"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bell, CheckCheck } from "lucide-react";
import { AdminPermissionGate } from "@/components/admin/ui/admin-permission-gate";
import { useAdminNotifications, useAdminUnreadCount } from "@/hooks/admin/use-admin-notifications";
import { useToast } from "@/contexts/ToastContext";
import { notificationHref } from "@/lib/notification-link";
import { formatNumber, formatPrice, timeAgo } from "@/lib/utils";

const PAGE = 30;

function AdminNotifications() {
  const router = useRouter();
  const toast = useToast();
  const [max, setMax] = useState(PAGE);
  const { items, error, markRead, markAllRead } = useAdminNotifications(max);
  const unread = useAdminUnreadCount();

  const readAll = async () => {
    try {
      await markAllRead();
    } catch {
      toast.error("تعذّر تحديث الإشعارات.");
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-end justify-between gap-3">
        <div>
          <h1 className="section-title flex items-center gap-2">
            <Bell /> إشعارات الإدارة
          </h1>
          <p className="section-subtitle">
            {unread > 0 ? `${unread > 99 ? "+99" : unread} غير مقروء` : "كل الإشعارات مقروءة"}
          </p>
        </div>
        {unread > 0 && (
          <button type="button" onClick={readAll} className="btn-secondary">
            <CheckCheck size={16} /> تعليم الكل كمقروء
          </button>
        )}
      </div>

      {error ? (
        <div role="alert" className="card p-8 text-center text-rose-700 dark:text-rose-300">
          تعذّر تحميل الإشعارات.
        </div>
      ) : items === null ? (
        <div className="space-y-3">
          {[...Array(3)].map((_, i) => <div key={i} className="skeleton h-28" />)}
        </div>
      ) : items.length === 0 ? (
        <div className="card p-8 text-center text-slate-500">لا توجد إعلانات بانتظار المراجعة.</div>
      ) : (
        <ul className="space-y-2">
          {items.map((n) => {
            const m = n.meta ?? {};
            const car = [m.make, m.model, m.year].filter(Boolean).join(" ");
            const submitted = m.submittedAt ? new Date(m.submittedAt) : null;
            return (
              <li key={n.id}>
                <button
                  type="button"
                  onClick={() => {
                    // Opening never waits for the write: offline, Firestore queues it.
                    if (!n.read) void markRead(n.id).catch(() => {});
                    router.push(notificationHref(n));
                  }}
                  className={`card flex w-full items-start gap-3 p-3 text-start transition hover:border-brand-300 ${
                    n.read ? "" : "border-brand-300 bg-brand-50/40 dark:border-brand-700 dark:bg-brand-900/10"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={n.image || "/icons/car-card.svg"}
                    alt=""
                    loading="lazy"
                    className="h-20 w-24 shrink-0 rounded-xl bg-slate-100 object-cover"
                  />
                  <span className="min-w-0 flex-1">
                    <span className={`block text-sm dark:text-white ${n.read ? "font-bold" : "font-black"}`}>
                      {n.title}
                    </span>
                    <span className="block text-xs text-slate-500">{n.body}</span>
                    <span className="mt-1 block text-sm font-bold dark:text-slate-100">
                      {car && `${car} • `}
                      <span className="text-brand-700 dark:text-brand-300">{
                        m.currency && m.currency !== "LYD" && m.price > 0
                          ? `${formatNumber(m.price)} ${m.currency}`
                          : formatPrice(m.price)
                      }</span>
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {m.sellerName && `${m.sellerName} • `}
                      <time dateTime={m.submittedAt} title={submitted?.toLocaleString("ar-LY")}>
                        {timeAgo(submitted ?? n.createdAt)}
                      </time>
                      {" • "}
                      <bdi dir="ltr">#{m.listingId}</bdi>
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {items && items.length >= max && (
        <button type="button" onClick={() => setMax(max + PAGE)} className="btn-secondary mx-auto flex">
          عرض المزيد
        </button>
      )}
    </div>
  );
}

export default function AdminNotificationsPage() {
  return (
    <AdminPermissionGate permission="listings.approve" label="إشعارات الإدارة">
      <AdminNotifications />
    </AdminPermissionGate>
  );
}
