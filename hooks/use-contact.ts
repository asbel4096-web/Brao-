"use client";

import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { clarityEvent } from "@/lib/clarity/event";
import { contactEvent } from "@/lib/clarity/policy";
import { loadContact } from "@/lib/contact";
import { tapResult, type Contact, type ContactKind, type PublicNumbers } from "@/lib/contact-core";

export type ContactChannel = "phone" | "whatsapp";
export type ContactTarget = { kind: ContactKind; id: string; numbers: PublicNumbers };

/** Reads the number after a tap, then opens the phone or WhatsApp. Does nothing if `place` (the page address) changed meanwhile. */
export function useOpenContact() {
  const toast = useToast();
  return useCallback(async ({ kind, id, numbers }: ContactTarget, channel: ContactChannel, onOpen?: () => void, place = () => window.location.pathname) => {
    const result = await tapResult(() => loadContact(kind, id, numbers), kind, channel, place);
    if (!result) return;
    if ("notice" in result) {
      if (result.notice === "failed") toast.error("تعذّر تحميل الرقم. تحقّق من اتصالك ثم حاول مجدداً.");
      else toast.warning(channel === "phone" ? "لا يوجد رقم هاتف للاتصال." : "لا يوجد رقم واتساب.");
      return;
    }
    onOpen?.();
    // الزر ليس رابطاً، فلا يراه مستمع النقر في recorder.ts.
    const event = contactEvent(result.href);
    if (event) clarityEvent(event);
    // Not window.open: browsers block a new window that opens after a wait.
    window.location.assign(result.href);
  }, [toast]);
}

/** For a page about one item: reads the numbers when it opens. Null while loading, signed out, or after a failure. */
export function useContact(kind: ContactKind, id: string | undefined, numbers: PublicNumbers): Contact | null {
  const uid = useAuth().user?.uid;
  const [contact, setContact] = useState<Contact | null>(null);
  const { phone, whatsapp } = numbers;
  useEffect(() => {
    setContact(null);
    if (!uid || !id) return;
    let stale = false;
    loadContact(kind, id, { phone, whatsapp }).then(
      (c) => { if (!stale) setContact(c); },
      () => {}, // The buttons try again on a tap and say what went wrong.
    );
    return () => { stale = true; };
  }, [kind, id, uid, phone, whatsapp]);
  return contact;
}
