"use client";

import { useEffect, useState } from "react";
import {
  collection, doc, getDocs, limit, onSnapshot, orderBy, query, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import type { AppNotification } from "@/lib/types";

/**
 * «New Listing Awaiting Review» notifications, written per reviewer by the Cloud Function
 * (functions/src/listingReview.ts) in the existing `notifications` collection. The rules let a user
 * read only their own, and the function writes only to roles that may approve listings.
 */
const TYPE = "admin_listing_pending";

const unreadQuery = (uid: string) =>
  query(
    collection(db, "notifications"),
    where("userId", "==", uid),
    where("type", "==", TYPE),
    where("read", "==", false)
  );

/** The signed-in reviewer's uid; null for anyone who cannot approve listings. */
function useReviewerUid(): string | null {
  const { user } = useAuth();
  const { can } = useAdminRole();
  return user && can("listings.approve") ? user.uid : null;
}

/** Live unread count (at most 100: the badge shows 99+). */
export function useAdminUnreadCount(): number {
  const uid = useReviewerUid();
  const [count, setCount] = useState(0);
  useEffect(() => {
    setCount(0);
    if (!uid) return;
    return onSnapshot(query(unreadQuery(uid), limit(100)), (s) => setCount(s.size), () => setCount(0));
  }, [uid]);
  return count;
}

/** Live list, newest first, read ones included (history). `items` is null while loading. */
export function useAdminNotifications(max: number) {
  const uid = useReviewerUid();
  const [items, setItems] = useState<AppNotification[] | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!uid) return;
    setError(false);
    return onSnapshot(
      query(
        collection(db, "notifications"),
        where("userId", "==", uid),
        where("type", "==", TYPE),
        orderBy("createdAt", "desc"),
        limit(max)
      ),
      (s) => setItems(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, "id">) }))),
      () => setError(true)
    );
  }, [uid, max]);

  const markRead = (id: string) => updateDoc(doc(db, "notifications", id), { read: true });

  const markAllRead = async () => {
    if (!uid) return;
    const { docs } = await getDocs(unreadQuery(uid));
    for (let i = 0; i < docs.length; i += 450) {
      const batch = writeBatch(db);
      docs.slice(i, i + 450).forEach((d) => batch.update(d.ref, { read: true }));
      await batch.commit();
    }
  };

  return { items, error, markRead, markAllRead };
}
