"use client";

import { useCallback, useEffect, useState } from "react";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { useAuth } from "@/contexts/AuthContext";
import {
  DEFAULT_HOMEPAGE_CONFIG,
  type HomepageConfig,
} from "@/lib/cms/types";

/**
 * إدارة إعدادات الصفحة الرئيسية.
 *
 * البنية:
 *   - homepageConfig/main → ترتيب الأقسام + featured listings IDs
 *
 * البنرات لا تُدار من هنا: هي حملات يقرؤها تبويب «البنرات» ويحفظها عبر دوال الخادم
 * (hooks/admin/use-banner-campaigns.ts و lib/banners/admin-client.ts)، والخادم وحده
 * يكتب نسختها العامة التي تقرؤها الصفحة الرئيسية.
 */

export function useHomepageConfig() {
  const { profile } = useAuth();
  const [config, setConfig] = useState<HomepageConfig>(DEFAULT_HOMEPAGE_CONFIG);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const snap = await getDoc(doc(db, "homepageConfig", "main"));
      if (snap.exists()) {
        setConfig({
          ...DEFAULT_HOMEPAGE_CONFIG,
          ...(snap.data() as any),
        });
      } else {
        // الـdoc غير موجود → الإعدادات الافتراضية
        setConfig(DEFAULT_HOMEPAGE_CONFIG);
      }
    } catch (err: any) {
      // eslint-disable-next-line no-console
      console.error("[homepage-config] load:", err?.code);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const save = useCallback(
    async (patch: Partial<HomepageConfig>) => {
      setSaving(true);
      try {
        const ref = doc(db, "homepageConfig", "main");
        await setDoc(
          ref,
          {
            ...config,
            ...patch,
            updatedAt: serverTimestamp(),
            updatedBy: profile?.email || "",
          },
          { merge: true }
        );
        setConfig((p) => ({ ...p, ...patch }));
      } finally {
        setSaving(false);
      }
    },
    [config, profile]
  );

  return { config, loading, saving, save, refresh: load };
}
