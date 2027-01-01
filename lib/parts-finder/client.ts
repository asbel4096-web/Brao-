/**
 * F07 — data for «ابحث عن قطعة لسيارتك»: part listings, the signed-in user's cars («سياراتي»,
 * users/{uid}/cars), the VIN decode (existing /api/vehicle-report, NHTSA) and the saved search
 * (users/{uid}/partSearches + photo in Storage users/{uid}/part-searches/).
 */
import {
  collection, doc, getDocs, limit, orderBy, query, serverTimestamp, setDoc, where,
} from "firebase/firestore";
import { getDownloadURL, ref as storageRef, uploadBytes } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
import { lighter } from "@/lib/media/lighter";
import { tracked } from "@/lib/media/report";
import { inStock } from "@/lib/storefront/core";
import { PART_CATEGORY_VALUES, PARTS_SEARCH_LIMIT, type FinderCar } from "./match";

export async function fetchPartCandidates(): Promise<Record<string, any>[]> {
  const snap = await getDocs(
    query(
      collection(db, "listings"),
      where("status", "==", "approved"),
      where("category", "in", PART_CATEGORY_VALUES),
      orderBy("createdAt", "desc"),
      limit(PARTS_SEARCH_LIMIT),
    ),
  );
  return snap.docs.map((d) => ({ ...d.data(), id: d.id })).filter((l) => inStock(l));
}

export interface GarageCar {
  id: string;
  makeName: string;
  modelName: string;
  year: number | null;
  engineLabel: string;
  nickname: string;
  vin: string;
}

export async function fetchMyCars(uid: string): Promise<GarageCar[]> {
  const snap = await getDocs(collection(db, "users", uid, "cars"));
  return snap.docs.map((d) => {
    const x = d.data() as Record<string, any>;
    return {
      id: d.id,
      makeName: String(x.makeName ?? ""),
      modelName: String(x.modelName ?? ""),
      year: typeof x.year === "number" ? x.year : null,
      engineLabel: String(x.engineLabel ?? ""),
      nickname: String(x.nickname ?? ""),
      vin: String(x.vin ?? ""),
    };
  });
}

export interface DecodedVin {
  make: string;
  model: string;
  year: number | null;
  engine: string;
}

/** Decodes through the site's existing /api/vehicle-report (NHTSA). Throws an Arabic message. */
export async function decodeVin(vin: string): Promise<DecodedVin> {
  let res: Response;
  try {
    res = await fetch(`/api/vehicle-report?vin=${encodeURIComponent(vin)}`);
  } catch {
    throw new Error("تعذّر الاتصال بمصدر بيانات رقم الهيكل. حاول مجدداً.");
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 400) throw new Error(body?.error || "رقم الهيكل غير صالح.");
  const d = body?.decoded;
  if (!res.ok || !d?.make) {
    throw new Error("لم نجد بيانات لهذا الرقم في المصدر الرسمي. اختر سيارتك من «سياراتي» أو تحقّق من الرقم.");
  }
  const engine = [
    d.engineDisplacementL ? `${Number(d.engineDisplacementL).toFixed(1)} لتر` : "",
    d.engineCylinders ? `${d.engineCylinders} سلندر` : "",
    d.fuelType || "",
  ].filter(Boolean).join(" · ");
  const y = Number(d.modelYear);
  return { make: String(d.make), model: String(d.model ?? ""), year: Number.isFinite(y) && y > 0 ? y : null, engine };
}

export async function savePartSearch(uid: string, car: FinderCar, partName: string, image?: File | null) {
  const ref = doc(collection(db, "users", uid, "partSearches"));
  let imageUrl: string | null = null;
  if (image) {
    const ready = await lighter(image, "parts");
    const up = await tracked("parts", "image", ready, () => uploadBytes(storageRef(storage, `users/${uid}/part-searches/${ref.id}.jpg`), ready, {
      contentType: ready.type || "image/jpeg",
    }));
    imageUrl = await getDownloadURL(up.ref);
  }
  await setDoc(ref, {
    carLabel: (car.label || "").slice(0, 120),
    brand: (car.brandNames[0] || "").slice(0, 60),
    model: (car.modelNames[0] || "").slice(0, 80),
    ...(car.year != null ? { year: car.year } : {}),
    ...(car.engine ? { engine: car.engine.slice(0, 80) } : {}),
    ...(car.vin ? { vin: car.vin.slice(0, 17) } : {}),
    partName: partName.trim().slice(0, 120),
    ...(imageUrl ? { imageUrl } : {}),
    createdAt: serverTimestamp(),
  });
}
