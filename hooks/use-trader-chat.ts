"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { doc, setDoc } from "firebase/firestore";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { db } from "@/lib/firebase";
import type { Listing, UserProfile } from "@/lib/types";
import { buildChatId, getTraderDisplayName } from "@/lib/utils";

/** «مراسلة» of the showroom page and of the merchant page: opens the chat, about the first listing when there is one. */
export function useTraderChat(trader: UserProfile | null, listings: Listing[], services: Listing[]): () => Promise<void> {
  const router = useRouter();
  const { user, profile } = useAuth();
  const toast = useToast();
  const [chatBusy, setChatBusy] = useState(false);

  return async () => {
    if (!trader) return;

    if (!user) {
      router.push(`/login?redirect=/traders/${trader.uid}`);
      return;
    }

    // لا يمكن للتاجر مراسلة نفسه
    if (trader.uid === user.uid) {
      toast.warning("لا يمكنك بدء محادثة مع نفسك.");
      return;
    }

    if (chatBusy) return;
    setChatBusy(true);

    try {
      if (!listings.length && !services.length) {
        toast.info("لا يوجد إعلان أو خدمة مرتبطة، لكن سيتم فتح محادثة عامة مع التاجر.");
      }

      const anchorItem = listings[0] || services[0];
      const listingId = anchorItem?.id || `trader_${trader.uid}`;
      const listingTitle = anchorItem?.title || `محادثة مع ${getTraderDisplayName(trader)}`;
      const listingImage = anchorItem?.images?.[0] || trader.photoURL || "";

      const chatId = buildChatId(user.uid, trader.uid, listingId);
      const chatRef = doc(db, "chats", chatId);

      // لا نقرأ المحادثة قبل إنشائها: قراءة مستند غير موجود تُرفض بقاعدة
      // المشاركين (resource=null) → "Missing or insufficient permissions".
      // بدلاً من ذلك نكتب بـ merge: ينشئها إن لم تكن موجودة، ولا يكتب فوق
      // محادثة قائمة (لا نضمّن createdAt/unreadCount حتى لا نُصفّر العدّادات).
      await setDoc(
        chatRef,
        {
          listingId,
          listingTitle,
          listingImage,
          participants: [user.uid, trader.uid].sort(),
          participantsInfo: {
            [user.uid]: {
              name: profile?.businessName || profile?.name || user.displayName || user.email || user.phoneNumber || "مستخدم",
              photoURL: profile?.photoURL || user.photoURL || "",
            },
            [trader.uid]: {
              name: getTraderDisplayName(trader),
              photoURL: trader.photoURL || "",
            },
          },
        },
        { merge: true }
      );

      router.push(`/messages/${chatId}`);
    } catch (err: any) {
      // بدون هذا الـcatch كان الزر «لا يفعل شيئاً» عند فشل الصلاحيات
      toast.error(err?.message || "تعذّر فتح المحادثة. حاول مجدداً.");
    } finally {
      setChatBusy(false);
    }
  };
}
