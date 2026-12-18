"use client";

import { useEffect, useState } from "react";
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
  where,
} from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import type { TopupRequest, TopupStatus } from "@/lib/wallet/topup";

/**
 * Hook للمستخدم - طلباته الخاصة.
 */
export function useMyTopupRequests() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<TopupRequest[]>([]);
  const [loading, setLoading] = useState(true);
  // Wallet Task 12: a failed read is reported (failed) instead of looking like "no requests".
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setFailed(false);
    if (!user?.uid) {
      setRequests([]);
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, "topupRequests"),
      where("userId", "==", user.uid),
      orderBy("createdAt", "desc"),
      limit(20)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          })) as TopupRequest[]
        );
        setLoading(false);
      },
      (err) => {
        // eslint-disable-next-line no-console
        console.warn("[topup-requests] error:", err?.code);
        setFailed(true);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [user?.uid, attempt]);

  // Task 12: a request awaiting its second approval is still open for the user.
  const pendingCount = requests.filter((r) => r.status === "pending" || r.status === "awaiting_second").length;

  const retry = () => {
    setLoading(true);
    setAttempt((n) => n + 1);
  };

  return { requests, loading, failed, retry, pendingCount };
}

/**
 * Hook للأدمن - كل الطلبات مع فلتر.
 */
export function useAdminTopupRequests(filter: TopupStatus | "all" = "pending") {
  const [requests, setRequests] = useState<TopupRequest[]>([]);
  const [loading, setLoading] = useState(true);
  // Wallet Task 10b: a failed read is reported (failed) instead of looking like an empty list.
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    setLoading(true);
    setFailed(false);

    // نقرأ كل الطلبات (مع limit عالٍ) ونفلتر client-side
    // لتجنّب composite index
    const q = query(
      collection(db, "topupRequests"),
      orderBy("createdAt", "desc"),
      limit(200)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        setRequests(
          snap.docs.map((d) => ({
            id: d.id,
            ...(d.data() as any),
          })) as TopupRequest[]
        );
        setLoading(false);
      },
      () => {
        setFailed(true);
        setLoading(false);
      }
    );

    return () => unsub();
  }, [attempt]);

  const filtered =
    filter === "all" ? requests : requests.filter((r) => r.status === filter);

  const stats = {
    total: requests.length,
    pending: requests.filter((r) => r.status === "pending").length,
    approved: requests.filter((r) => r.status === "approved").length,
    rejected: requests.filter((r) => r.status === "rejected").length,
    totalApproved: requests
      .filter((r) => r.status === "approved")
      .reduce((sum, r) => sum + r.amount, 0),
  };

  const retry = () => setAttempt((n) => n + 1);

  return { requests: filtered, allRequests: requests, loading, failed, retry, stats };
}
