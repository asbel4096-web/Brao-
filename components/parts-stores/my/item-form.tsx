"use client";

import { useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Loader2, PackageX, Plus } from "lucide-react";
import { LOAD_FAILED, Loading, Message, Retry } from "@/components/electronics/ui";
import { PhotoTools, moved, usePhotoOrder } from "@/components/media/photo-order";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useToast } from "@/contexts/ToastContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { CallError, errorMessage } from "@/lib/electronics/client";
import { editFormPhoto, originalOf } from "@/lib/media/form-photo";
import { withinSize } from "@/lib/media/report";
import { REPEATED, withoutRepeats } from "@/lib/media/same-photo";
import { CAR_MODELS } from "@/lib/parts-stores/carModels";
import { CATEGORIES, CONDITIONS, LIMITS, ORIGINALITY, type PartsItem, type PartsPrivate } from "@/lib/parts-stores/core";
import { carYears, emptyItem, itemForm, itemProblems, type ItemForm } from "@/lib/parts-stores/desk";
import { CARS_MAX, YEAR_MIN, findModel, formatCar, type CarLine } from "@/lib/parts-stores/fit";
import { readMyItem, saveItem } from "@/lib/parts-stores/my-client";
import { Choices, DESK, MyShop, NeedsShop, PickImages, Picture, Problem, Tag, TextField, Thumb, useFormState } from "./shared";

/** A new part, a copy of one (`?copy=`), or a part to change (`?id=`). */
export function ItemFormPage() {
  const at = useSearchParams(), id = at.get("id"), from = id ?? at.get("copy");
  return (
    <MyShop title={id ? "تعديل القطعة" : "أضف قطعة"}>
      {(uid, s) => <NeedsShop shop={s}>{from ? <Open key={from + !!id} uid={uid} from={from} copy={!id} /> : <Form uid={uid} />}</NeedsShop>}
    </MyShop>
  );
}
type Stored = { item: PartsItem; own: PartsPrivate };
function Open({ uid, from, copy }: { uid: string; from: string; copy: boolean }) {
  const read = useRead<Stored | null>(`my part ${uid} ${from}`, () => readMyItem(uid, from));
  if (read.loading) return <Loading />;
  if (read.failed) return <Message icon={PackageX} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  return read.value ? <Form uid={uid} stored={read.value} copy={copy} /> : <Message icon={PackageX} text="لم تعد هذه القطعة متاحة" />;
}

function Form({ uid, stored, copy = false }: { uid: string; stored?: Stored; copy?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const isNew = !stored || copy;
  // The same for every try, so a lost answer does not leave two parts.
  const [id] = useState(() => (isNew ? crypto.randomUUID() : stored.item.id));
  const [d, setD] = useState<ItemForm>(() => (stored ? itemForm(stored.item, stored.own, copy) : emptyItem()));
  const [stockVersion, setStockVersion] = useState(stored?.own.stockVersion ?? 0);
  const [addingCar, setAddingCar] = useState(false);
  const form = useFormState();
  const problems = itemProblems(d);
  const code = (k: string) => form.codeOf(problems, k);
  const set = (change: Partial<ItemForm>, field = Object.keys(change)[0]) => (setD((x) => ({ ...x, ...change })), form.touched(field));

  /* -------- pictures: the shared media engine -------- */
  const images = useRef(d.images);
  images.current = d.images;
  const addImages = async (list: FileList | null) => {
    const all = [...(list ?? [])], chosen = all.filter((f) => f.type.startsWith("image/"));
    if (chosen.length < all.length) toast.warning("اختر صوراً فقط");
    const { files: fit, refused } = await withinSize(chosen, "parts");
    if (refused) toast.warning(refused);
    const have = images.current.flatMap((k) => (form.files[k] ? [originalOf(form.files[k])] : []));
    const { files: fresh, repeated } = await withoutRepeats(have, fit);
    if (repeated) toast.warning(REPEATED);
    const keys = form.keep(fresh, LIMITS.images - images.current.length);
    if (keys.length) set({ images: [...images.current, ...keys] });
  };
  const [editing, setEditing] = useState("");
  const editImage = async (key: string) => {
    setEditing(key);
    try {
      const next = await editFormPhoto(key, form.files, "parts");
      if (next) set({ images: images.current.map((k) => (k === key ? next : k)) });
    } catch {
      toast.error("تعذّر فتح الصورة للتعديل. حاول مرة أخرى.");
    }
    setEditing("");
  };
  const order = usePhotoOrder((from, to) => set({ images: moved(d.images, from, to) }));

  const save = async () => {
    form.tried();
    if (Object.keys(problems).length) return toast.warning("أكمل البيانات المطلوبة");
    form.setBusy(true);
    try {
      await saveItem(uid, id, d, isNew ? null : { revision: stored.item.revision, stockVersion }, form.files, form.uploaded);
      form.setDirty(false);
      toast.success("حُفظت القطعة");
      router.push(DESK);
    } catch (e) {
      if (e instanceof CallError) {
        form.setRefused(e.fields);
        // Another phone sold some: the number of now is shown, to be looked at before saving again.
        if (e.reason === "stock-changed") {
          const now = await readMyItem(uid, id).catch(() => null);
          if (now) {
            setStockVersion(now.own.stockVersion);
            setD((x) => ({ ...x, quantity: String(now.own.quantity) }));
          }
        }
      }
      toast.error(errorMessage(e));
      form.setBusy(false);
    }
  };
  const field = (k: "name" | "partNumber" | "maker" | "price" | "quantity" | "sku" | "shelf" | "description", label: string, more: Omit<Parameters<typeof TextField>[0], "field" | "label" | "value" | "code" | "onChange">) =>
    <TextField field={k} label={label} value={d[k]} code={code(k)} {...more} onChange={(v) => set({ [k]: v })} />;
  const check = (on: boolean, label: string, onChange: (v: boolean) => void) => (
    <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-bold text-slate-800 dark:text-slate-100">
      <input type="checkbox" className="h-5 w-5 accent-brand-600" checked={on} onChange={(e) => onChange(e.target.checked)} /> {label}
    </label>
  );
  return (
    <>
      <form onSubmit={(e) => (e.preventDefault(), void save())}>
        <fieldset disabled={form.busy} className="space-y-6">
          <legend className="sr-only">بيانات القطعة</legend>
          {copy && <p className="text-sm leading-7 text-slate-600 dark:text-slate-300">نسخة من قطعة أخرى: الكمية صفر ورمز المحل فارغ. عدّل ما يختلف ثم احفظ.</p>}
          <div>
            <div className="flex flex-wrap items-center gap-3">
              {d.images.map((p, n) => (
                <Thumb key={p} label={`إزالة الصورة ${n + 1}`} onRemove={() => set({ images: d.images.filter((x) => x !== p) })} place={n} over={order.over === n}
                  tools={<PhotoTools label={`الصورة ${n + 1}`} busy={editing === p} onEdit={() => void editImage(p)} handle={order.handle(n)} />}>
                  <Picture at={p} files={form.files} alt={`صورة ${n + 1}`} />
                </Thumb>
              ))}
              {d.images.length < LIMITS.images && <PickImages multiple label="أضف صوراً" onPick={(f) => void addImages(f)} />}
            </div>
            <Problem field="images" code={code("images")} />
          </div>
          {field("name", "اسم القطعة", { hint: "فحمات فرامل أمامية", max: 80 })}
          <Choices field="categoryId" label="القسم" all={CATEGORIES} value={d.categoryId} code={code("categoryId")} onPick={(categoryId) => set({ categoryId })} />
          <Choices field="condition" label="الحالة" all={CONDITIONS} value={d.condition} code={code("condition")} onPick={(condition) => set({ condition })} />
          <Choices field="originality" label="الأصالة (اختياري)" all={ORIGINALITY} value={d.originality} code={code("originality")} onPick={(v) => set({ originality: d.originality === v ? null : v })} />
          <div className="grid gap-4 sm:grid-cols-2">
            {field("quantity", "الكمية", { max: 5, mode: "numeric", help: "لا يراها الزبائن" })}
            {field("price", "السعر (اختياري)", { max: 12, mode: "decimal", help: "إن تركته فارغاً يظهر «السعر عند الطلب»" })}
          </div>
          <div>
            <p className="label">السيارات المتوافقة</p>
            {check(d.universal, "تناسب كل السيارات", (universal) => set({ universal }, "cars"))}
            {!d.universal && (
              <div className="mt-1 flex flex-wrap items-center gap-2">
                {d.cars.map((c) => <Tag key={JSON.stringify(c)} label={`إزالة ${formatCar(c)}`} onRemove={() => set({ cars: d.cars.filter((x) => x !== c) })}>{formatCar(c)}</Tag>)}
                {d.cars.length < CARS_MAX && <button type="button" onClick={() => setAddingCar(true)} className="btn-secondary"><Plus size={16} /> أضف سيارة</button>}
              </div>
            )}
            {!d.universal && !d.cars.length && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">إن لم تذكرها يرى الزبون «تحقّق مع البائع».</p>}
            <Problem field="cars" code={code("cars")} />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            {field("partNumber", "رقم القطعة (اختياري)", { hint: "04465-33450", max: 40, mode: "ltr" })}
            {field("maker", "الشركة المصنّعة (اختياري)", { max: 40 })}
          </div>
          {field("description", "الوصف (اختياري)", { max: 1000, lines: 3 })}
          <section className="space-y-4">
            <h2 className="text-lg font-black text-slate-950 dark:text-white">لك وحدك</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("sku", "رمز المحل (اختياري)", { max: 40, help: "رمزك أنت للقطعة، ولا يتكرر. يفيد مع ملف Excel." })}
              {field("shelf", "مكان الرف (اختياري)", { max: 40 })}
            </div>
            {check(d.hidden, "إخفاء القطعة عن الزبائن", (hidden) => set({ hidden }))}
          </section>
          <button type="submit" className="btn-primary w-full">{form.busy ? <><Loader2 className="animate-spin" size={18} /> جارٍ الحفظ…</> : "حفظ القطعة"}</button>
        </fieldset>
      </form>
      <Sheet open={addingCar} title="سيارة تناسبها القطعة" onClose={() => setAddingCar(false)}>
        <CarLineForm last={d.cars[d.cars.length - 1]} onAdd={(c) => {
          if (!d.cars.some((x) => JSON.stringify(x) === JSON.stringify(c))) set({ cars: [...d.cars, c] });
          setAddingCar(false);
        }} />
      </Sheet>
    </>
  );
}

const OTHER = "*";
/** One car the part fits: the brand, then the model and the years when they matter. Parts often fit more models of the same brand. */
function CarLineForm({ last, onAdd }: { last?: CarLine; onAdd: (c: CarLine) => void }) {
  const [brandId, setBrand] = useState(last?.brandId ?? "");
  const [model, setModel] = useState("");
  const [typed, setTyped] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const wrong = !!from && !!to && Number(to) < Number(from), newest = new Date().getFullYear() + 1;
  const add = () => {
    const text = model === OTHER ? typed.trim() : "";
    // A typed name is looked up too: «camry» is the model of the list.
    const modelId = text ? findModel(brandId, text) : model && model !== OTHER ? model : null;
    onAdd({ brandId, modelId, model: modelId || !text ? null : text, ...carYears(from, to) });
  };
  const year = (label: string, value: string, onChange: (v: string) => void) => (
    <label className="block"><span className="label">{label}</span>
      <select className="input" value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">—</option>
        {Array.from({ length: newest - YEAR_MIN + 1 }, (_, i) => <option key={i}>{newest - i}</option>)}
      </select>
    </label>
  );
  return (
    <form className="space-y-4" onSubmit={(e) => (e.preventDefault(), add())}>
      <label className="block"><span className="label">الماركة</span>
        <select className="input" value={brandId} onChange={(e) => (setBrand(e.target.value), setModel(""))}>
          <option value="">اختر الماركة</option>
          {Object.entries(CAR_MODELS).map(([id, b]) => <option key={id} value={id}>{b.names[0]}</option>)}
        </select>
      </label>
      {brandId && (
        <>
          <label className="block"><span className="label">الموديل</span>
            <select className="input" value={model} onChange={(e) => setModel(e.target.value)}>
              <option value="">كل الموديلات</option>
              {CAR_MODELS[brandId]?.models.map((m) => <option key={m.id} value={m.id}>{m.names[0]}</option>)}
              <option value={OTHER}>موديل آخر</option>
            </select>
          </label>
          {model === OTHER && <label className="block"><span className="label">اكتب الموديل</span><input className="input" maxLength={40} value={typed} onChange={(e) => setTyped(e.target.value)} /></label>}
          <div className="grid grid-cols-2 gap-3">{year("من سنة", from, setFrom)}{year("إلى سنة", to, setTo)}</div>
          <p className="text-xs text-slate-600 dark:text-slate-300">لسنة واحدة اخترها في الخانتين. الخانة الفارغة تعني بلا حد.</p>
          {wrong && <p role="alert" className="text-sm font-bold text-rose-700 dark:text-rose-300">السنة الأولى أكبر من الأخيرة</p>}
        </>
      )}
      <button type="submit" disabled={!brandId || wrong || (model === OTHER && !typed.trim())} className="btn-primary w-full">أضف السيارة</button>
    </form>
  );
}
