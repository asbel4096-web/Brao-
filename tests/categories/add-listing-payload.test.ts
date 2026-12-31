import test from "node:test";
import assert from "node:assert/strict";
import {
  buildListingPayload,
  editClearsSubcategory,
  editedSpecs,
  initialListingForm,
  missingRequiredCategoryField,
  NEW_CATEGORY_FIELD_KEYS,
  plateDocPath,
  validatePlateDoc,
  PLATE_DOC_TOO_LARGE,
  EBIKE_HINT,
  showsEbikeHint,
  type ListingFormState,
} from "../../lib/listing-payload";
import {
  parseCategorySettings,
  visibleCategoryNames,
  visibleSubcategories,
} from "../../lib/category-settings";
import { getCategoryConfig } from "../../lib/category-config";
import { categories } from "../../lib/categories";

const UID = "user-1";

function form(over: Partial<ListingFormState>): ListingFormState {
  return { ...initialListingForm, title: "عنوان", price: "1000", ...over };
}

test("marine form: subcategory + enginePower + lengthMeters", () => {
  const p = buildListingPayload(
    form({
      category: "مركبات بحرية",
      subcategory: "boats",
      enginePower: "250",
      lengthMeters: "12",
      condition: "مستعمل",
    }),
    UID
  );
  assert.equal(p.category, "مركبات بحرية");
  assert.equal(p.subcategory, "boats");
  assert.equal(p.enginePower, 250);
  assert.equal(p.lengthMeters, 12);
  assert.equal(p.condition, "مستعمل");
  assert.equal(p.ownerId, UID);
  assert.equal(p.status, "pending");
  assert.ok(!("plateOwnershipDeclared" in p));
});

test("cars form: no subcategory and no new-category keys", () => {
  const p = buildListingPayload(
    // stale values from another category must not leak into a car listing
    form({ category: "سيارات", subcategory: "boats", enginePower: "250" }),
    UID
  );
  assert.ok(!("subcategory" in p));
  for (const k of NEW_CATEGORY_FIELD_KEYS) assert.ok(!(k in p), k);
});

test("plates form: plateOwnershipDeclared:true + plate fields", () => {
  const p = buildListingPayload(
    form({
      category: "لوحات أرقام مميزة",
      subcategory: "special-numbers",
      plateNumber: " 5-12345 ",
      plateType: "خصوصي",
      plateCity: "طرابلس",
    }),
    UID
  );
  assert.equal(p.plateOwnershipDeclared, true);
  assert.equal(p.plateNumber, "5-12345");
  assert.equal(p.plateType, "خصوصي");
  assert.equal(p.plateCity, "طرابلس");
  assert.equal(p.subcategory, "special-numbers");
});

test("subcategory from another category is dropped", () => {
  const p = buildListingPayload(
    form({ category: "مركبات بحرية", subcategory: "excavators" }),
    UID
  );
  assert.ok(!("subcategory" in p));
});

test("numbers follow the app (int.tryParse): non-integers become null, empty is absent", () => {
  const p = buildListingPayload(
    form({ category: "مركبات بحرية", subcategory: "boats", lengthMeters: "7.5", enginePower: "" }),
    UID
  );
  assert.equal(p.lengthMeters, null);
  assert.ok(!("enginePower" in p));
});

test("every new field key is reachable through some category config", () => {
  const all = new Set<string>();
  for (const c of categories) for (const f of getCategoryConfig(c.slug).fields) all.add(f.key);
  for (const k of NEW_CATEGORY_FIELD_KEYS) assert.ok(all.has(k), k);
  // and every key the new categories use is either a new key or one the page already saves
  const existing = new Set([
    "title", "brand", "model", "year", "condition", "description", "price", "city",
    "phone", "mileage", "engine", "fuel", "transmission", "color", "vin", "features",
  ]);
  for (const slug of [
    "heavy-machinery", "marine", "caravans-trailers", "agricultural", "number-plates",
    "e-mobility", "accessible-vehicles", "workshop-equipment", "moto-bus-parts",
    "lighting", "body-parts", "suspension-brakes",
  ]) {
    for (const f of getCategoryConfig(slug).fields) {
      assert.ok(existing.has(f.key) || (NEW_CATEGORY_FIELD_KEYS as readonly string[]).includes(f.key), `${slug}.${f.key}`);
    }
  }
});

test("all new keys of a category end up in the payload", () => {
  const p = buildListingPayload(
    form({
      category: "مركبات ذوي الاحتياجات الخاصة",
      subcategory: "modified",
      bodyType: "فان",
      importSource: "خليجي",
      registration: "مسجلة",
      customsStatus: "ترانزيت",
      paintStatus: "رشّة",
      modificationType: "رافعة كرسي",
      modificationNotes: " رافعة خلفية ",
    }),
    UID
  );
  assert.equal(p.bodyType, "فان");
  assert.equal(p.importSource, "خليجي");
  assert.equal(p.registration, "مسجلة");
  assert.equal(p.customsStatus, "ترانزيت");
  assert.equal(p.paintStatus, "رشّة");
  assert.equal(p.modificationType, "رافعة كرسي");
  assert.equal(p.modificationNotes, "رافعة خلفية");
});

test("required category fields: plateNumber and condition", () => {
  assert.equal(
    missingRequiredCategoryField(form({ category: "لوحات أرقام مميزة" })),
    "رقم اللوحة: هذا الحقل مطلوب"
  );
  assert.equal(
    missingRequiredCategoryField(form({ category: "لوحات أرقام مميزة", plateNumber: "123" })),
    null
  );
  assert.equal(missingRequiredCategoryField(form({ category: "مركبات بحرية" })), "الحالة مطلوب");
  // legacy categories are not changed by this task
  assert.equal(missingRequiredCategoryField(form({ category: "قطع غيار سيارات" })), null);
});

test("plate document path and validation", () => {
  assert.equal(plateDocPath("u1", "L1", 1700), "private-docs/u1/plates/L1/1700.jpg");
  assert.equal(validatePlateDoc({ type: "image/jpeg", size: 15 * 1024 * 1024 + 1 }), PLATE_DOC_TOO_LARGE);
  assert.equal(PLATE_DOC_TOO_LARGE, "حجم الصورة يجب أن يكون أقل من 15 ميغابايت");
  assert.equal(validatePlateDoc({ type: "image/png", size: 1000 }), null);
  assert.ok(validatePlateDoc({ type: "application/pdf", size: 1000 }));
  assert.ok(validatePlateDoc({ type: "image/jpeg", size: 0 }));
});

test("plate document: HEIC/HEIF rejected with the invalid-type error", () => {
  const typeErr = "نوع الصورة غير مدعوم (المسموح: JPG أو PNG أو WebP).";
  assert.equal(validatePlateDoc({ type: "image/heic", size: 1000 }), typeErr);
  assert.equal(validatePlateDoc({ type: "image/heif", size: 1000 }), typeErr);
  assert.equal(validatePlateDoc({ type: "image/webp", size: 1000 }), null);
  assert.equal(validatePlateDoc({ type: "image/jpeg", size: 1000 }), null);
});

test("plate document size boundary matches storage (size < 15 MiB)", () => {
  assert.equal(validatePlateDoc({ type: "image/jpeg", size: 15728640 }), PLATE_DOC_TOO_LARGE);
  assert.equal(validatePlateDoc({ type: "image/jpeg", size: 15728639 }), null);
});

test("e-mobility hint for bicycles and motorcycles only", () => {
  assert.equal(EBIKE_HINT, "للدراجات الكهربائية اختر قسم سكوترات ودراجات كهربائية");
  assert.equal(showsEbikeHint("دراجات هوائية"), true);
  assert.equal(showsEbikeHint("دراجات نارية"), true);
  assert.equal(showsEbikeHint("سيارات"), false);
});

test("category settings: parse, hidden categories, disabled subcategories, order", () => {
  const settings = parseCategorySettings([
    { id: "cs_marine", data: { kind: "category_settings", active: false } },
    { id: "cs_number-plates", data: { slug: "number-plates", disabledSubcategories: ["premium", 3] } },
    { id: "cs_trucks", data: { order: -1 } },
  ]);
  assert.equal(settings.marine.active, false);
  assert.equal(settings["number-plates"].active, true);
  assert.deepEqual(settings["number-plates"].disabledSubcategories, ["premium"]);

  const names = visibleCategoryNames(settings);
  assert.ok(!names.includes("مركبات بحرية"));
  assert.equal(names[0], "شاحنات");
  assert.equal(names.length, categories.length - 1);

  assert.deepEqual(
    visibleSubcategories("لوحات أرقام مميزة", settings).map((s) => s.slug),
    ["special-numbers", "other"]
  );
  assert.equal(visibleSubcategories("سيارات", settings).length, 0);
  // no settings at all → everything visible, seed order
  assert.equal(visibleCategoryNames({})[0], categories[0].name);
});

// Final review finding 3 (2026-12-18): the edit page changes the category with a merge-style
// updateDoc; the old subcategory slug must be removed when the category changes.
test("editClearsSubcategory: a real category change clears the subcategory", () => {
  assert.equal(editClearsSubcategory("معدات ثقيلة وإنشائية", "زيوت ومواد مضافة"), true);
  assert.equal(editClearsSubcategory("heavy-machinery", "سيارات"), true);
  assert.equal(editClearsSubcategory("كماليات سيارات", ""), true);
});
test("editClearsSubcategory: same category (name or slug) keeps it", () => {
  assert.equal(editClearsSubcategory("كماليات سيارات", "كماليات سيارات"), false);
  assert.equal(editClearsSubcategory("accessories", "كماليات سيارات"), false);
  assert.equal(editClearsSubcategory(" number-plates ", "لوحات أرقام مميزة"), false);
  assert.equal(editClearsSubcategory("", ""), false);
});

test("editedSpecs: details the listing never had are left out, not saved as undefined", () => {
  assert.deepEqual(editedSpecs({ title: "فلتر" }), {});
  assert.deepEqual(editedSpecs({ fuel: "ديزل", features: ["كاميرا"] }), { fuel: "ديزل", features: ["كاميرا"] });
  assert.deepEqual(editedSpecs({ fuel: "", transmission: null, features: [], defects: [] }),
    { fuel: "", transmission: null, features: [], defects: [] });
});
