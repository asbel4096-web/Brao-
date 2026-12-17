"use client";

import { useEffect, useState } from "react";
import { collection, onSnapshot, query, where } from "firebase/firestore";
import { db } from "@/lib/firebase";
import {
  CATEGORY_SETTINGS_KIND,
  parseCategorySettings,
  type CategorySettingsMap,
} from "@/lib/category-settings";

/**
 * useCategorySettings — إعدادات الأدمن للأقسام (إخفاء قسم، ترتيب، إخفاء فئات فرعية)
 * من مستندات `taxonomy` بـ `kind:'category_settings'` (معرّفاتها cs_<slug>).
 * مطابق لـ categorySettingsProvider في التطبيق: ترشيح kind فقط (بلا فهرس مركّب)،
 * وعند التحميل أو الخطأ تُرجع خريطة فارغة (= كل شيء ظاهر، مثل `asData?.value ?? {}`).
 */
export function useCategorySettings(): CategorySettingsMap {
  const [settings, setSettings] = useState<CategorySettingsMap>({});

  useEffect(() => {
    const q = query(
      collection(db, "taxonomy"),
      where("kind", "==", CATEGORY_SETTINGS_KIND)
    );
    const unsub = onSnapshot(
      q,
      (snap) =>
        setSettings(
          parseCategorySettings(
            snap.docs.map((d) => ({ id: d.id, data: d.data() as Record<string, unknown> }))
          )
        ),
      (err) => {
        console.warn("category settings", err);
        setSettings({});
      }
    );
    return unsub;
  }, []);

  return settings;
}
