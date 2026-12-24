"use client";

import { useEffect, useRef, useState } from "react";
import { impressions } from "@/lib/analytics/impressions";
import { authEvents, setAnalyticsSink, track } from "@/lib/analytics/track";
import { usePathname } from "next/navigation";
import type { User } from "firebase/auth";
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
      onNewSession: impressions.reset,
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

// عند تحميل الوحدة، قبل أي useEffect في الصفحات.
if (typeof window !== "undefined") {
  setAnalyticsSink((name, params) => {
    if (!window.location.pathname.startsWith("/admin")) getClient()?.track(name, params);
  });
}

const LAST_LOGIN_KEY = "analytics_last_login";

/** إعادة تحميل الصفحة أو لسان ثانٍ لا يكرّران الدخول نفسه. */
function trackAccountChange(before: string | null, user: User | null) {
  const signedInAt = user?.metadata.lastSignInTime;
  const events = authEvents(before, user?.uid ?? null, {
    created: Date.parse(user?.metadata.creationTime ?? "") || undefined,
    lastSignIn: Date.parse(signedInAt ?? "") || undefined,
    now: Date.now(),
  });
  if (user && events.length) {
    const key = `${user.uid} ${signedInAt}`;
    try {
      if (window.localStorage.getItem(LAST_LOGIN_KEY) === key) return;
      window.localStorage.setItem(LAST_LOGIN_KEY, key);
    } catch {
      /* التخزين محظور */
    }
  }
  events.forEach((name) => track(name));
}

/** يبدأ الجلسة والحضور ما دامت الصفحة ظاهرة. صفحات الإدارة لا تُتتبَّع. */
export function AnalyticsProvider() {
  const { user, loading } = useAuth();
  const tracked = !usePathname().startsWith("/admin");
  const presence = useRef<ReturnType<typeof createPresence> | null>(null);
  const uid = user?.uid ?? null;
  const announced = useRef<string | null>(null);
  // لا حضور حتى يؤكّد الخادم أن الجمع مُفعَّل.
  const [enabled, setEnabled] = useState(false);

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

  useEffect(() => getClient()?.onEnabled(setEnabled), []);

  // تغيّر الحساب يُرسل فوراً (بعد بدء الجلسة أعلاه).
  useEffect(() => {
    if (loading || !tracked || uid === announced.current) return;
    if (document.visibilityState !== "visible") return;
    trackAccountChange(announced.current, user);
    announced.current = uid;
    void getClient()?.ping();
  }, [uid, loading, tracked]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!DATABASE_URL || !uid || !tracked || !enabled) return;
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
  }, [uid, tracked, enabled]);

  return null;
}
