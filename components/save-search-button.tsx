"use client";

/**
 * F04 «حفظ البحث المفضل»: saves the current search as an alert in the account
 * (users/{uid}/searchAlerts — the same list as «تنبيهات سياراتي» on the app and /alerts here).
 */
import { useState } from "react";
import Link from "next/link";
import { addDoc, collection, serverTimestamp } from "firebase/firestore";
import { BookmarkPlus } from "lucide-react";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import { buildSavedSearch, type SavedSearchInput } from "@/lib/saved-search";

export function SaveSearchButton(props: SavedSearchInput) {
  const { user } = useAuth();
  const [state, setState] = useState<"idle" | "busy" | "done" | "error" | "empty">("idle");

  if (!user) {
    return (
      <Link href="/login?next=/listings" className="inline-flex items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300">
        <BookmarkPlus size={15} /> سجّل الدخول لحفظ البحث
      </Link>
    );
  }

  const save = async () => {
    if (state === "busy" || state === "done") return;
    const payload = buildSavedSearch(props);
    if (!payload) {
      setState("empty");
      return;
    }
    setState("busy");
    try {
      await addDoc(collection(db, "users", user.uid, "searchAlerts"), {
        ...payload,
        userId: user.uid,
        isActive: true,
        createdAt: serverTimestamp(),
        notifiedListingIds: [],
      });
      setState("done");
    } catch {
      setState("error");
    }
  };

  const label =
    state === "done" ? "حُفظ في تنبيهاتي" : state === "busy" ? "جارٍ الحفظ…" : state === "error" ? "تعذّر الحفظ، أعد المحاولة" : state === "empty" ? "اختر كلمة أو فلتراً أولاً" : "احفظ هذا البحث";
  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={save}
        disabled={state === "busy" || state === "done"}
        className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
      >
        <BookmarkPlus size={15} /> {label}
      </button>
      {state === "done" && (
        <Link href="/alerts" className="text-xs font-bold text-brand-700 underline dark:text-brand-300">
          عرض
        </Link>
      )}
    </span>
  );
}
