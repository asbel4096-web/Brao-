"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { auth } from "@/lib/firebase";
import { AnalyticsRejected, createAnalyticsClient, type AnalyticsClient } from "@/lib/analytics/client";
import { createPresence } from "@/lib/analytics/presence-controller";

const ENDPOINT = process.env.NEXT_PUBLIC_ANALYTICS_URL;
const DATABASE_URL = process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL;

let client: AnalyticsClient | null = null;

function getClient(): AnalyticsClient | null {
  if (!ENDPOINT) return null;
  try {
    client ??= createAnalyticsClient({
      local: window.localStorage,
      session: window.sessionStorage,
      now: Date.now,
      newId: () => crypto.randomUUID(),
      every: (ms, fn) => {
        const id = window.setInterval(fn, ms);
        return () => window.clearInterval(id);
      },
      send: async (batch, { keepalive }) => {
        const token = await auth.currentUser?.getIdToken().catch(() => undefined);
        const response = await fetch(ENDPOINT, {
          method: "POST",
          keepalive,
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(batch),
        });
        if (response.status === 400) throw new AnalyticsRejected();
        if (!response.ok) throw new Error(`analytics ${response.status}`);
        return response.json();
      },
    });
  } catch {
    return null; // التخزين محظور (تصفّح خاص صارم): لا تتبّع.
  }
  return client;
}

/** يبدأ الجلسة والحضور ما دامت الصفحة ظاهرة. صفحات الإدارة لا تُتتبَّع. */
export function AnalyticsProvider() {
  const { user } = useAuth();
  const tracked = !usePathname().startsWith("/admin");
  const presence = useRef<ReturnType<typeof createPresence> | null>(null);
  const uid = user?.uid ?? null;

  useEffect(() => {
    const analytics = getClient();
    if (!analytics || !tracked) return;
    const sync = () => {
      if (document.visibilityState === "visible") analytics.resume();
      else void analytics.background();
    };
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      document.removeEventListener("visibilitychange", sync);
      void analytics.background();
    };
  }, [tracked]);

  useEffect(() => {
    if (!DATABASE_URL || !uid || !tracked) return;
    let cancelled = false;
    let onChange: (() => void) | null = null;
    // firebase/database تُحمَّل عند الحاجة فقط.
    void import("@/lib/analytics/presence").then(({ firebasePresencePort }) => {
      if (cancelled) return;
      presence.current ??= createPresence(firebasePresencePort(DATABASE_URL));
      onChange = () => {
        if (document.visibilityState === "visible") presence.current!.start(uid);
        else presence.current!.stop();
      };
      onChange();
      document.addEventListener("visibilitychange", onChange);
    });
    return () => {
      cancelled = true;
      if (onChange) document.removeEventListener("visibilitychange", onChange);
      presence.current?.stop();
    };
  }, [uid, tracked]);

  return null;
}
