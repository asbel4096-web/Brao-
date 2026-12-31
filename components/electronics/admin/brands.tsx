"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ImagePlus, Plus, Smartphone } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/contexts/ToastContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { CallError, errorMessage } from "@/lib/electronics/client";
import type { Category, Errors } from "@/lib/electronics/core";
import { catalogError, idFrom } from "@/lib/electronics/staff";
import { readCatalogNow, readOtherBrands, saveBrand, type EditBrand } from "@/lib/electronics/staff-client";
import { cn } from "@/lib/utils";
import { smallButton } from "../owner-tools";
import { Avatar, Block, Chip, LOAD_FAILED, Loading, Message, Retry } from "../ui";
import { Check, NumberBox, TextBox } from "./categories";

export function BrandsEditor() {
  const read = useRead("staff catalog", readCatalogNow);
  const [open, setOpen] = useState<EditBrand | null>(null);
  const [text, setText] = useState("");
  if (read.loading) return <Loading />;
  if (!read.value) return <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />;
  const { brands, categories } = read.value;
  const wanted = text.trim().toLowerCase();
  const shown = brands.filter((b) => b.nameAr.includes(wanted) || b.nameEn.toLowerCase().includes(wanted));
  const create = (name = "") => setOpen({
    id: "", nameAr: name, nameEn: /[a-z]/i.test(name) ? name : "", logo: null, categoryIds: [], order: Math.max(0, ...brands.map((b) => b.order)) + 1, active: true, version: 0,
  });
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-3">
        <input type="search" className="input min-w-0 flex-1 basis-56" dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="ابحث عن ماركة" aria-label="ابحث عن ماركة" />
        <button type="button" className="btn-primary px-4 py-2.5" onClick={() => create()}><Plus size={16} /> ماركة جديدة</button>
      </div>
      {!shown.length && <Message icon={Smartphone} text={brands.length ? "لا توجد ماركة بهذا الاسم" : "لا توجد ماركات بعد"} />}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((b) => (
          <button key={b.id} type="button" onClick={() => setOpen(b)} className={cn("card flex items-center gap-3 p-3 text-start transition hover:border-brand-300", !b.active && "opacity-60")}>
            <Avatar name={b.nameEn} src={b.logo ?? ""} />
            <span className="min-w-0">
              <b className="block truncate">{b.nameAr}{!b.active && " (متوقفة)"}</b>
              <span className="block truncate text-xs text-slate-500 dark:text-slate-400">{b.categoryIds.map((id) => categories.find((c) => c.id === id)?.nameAr ?? id).join("، ")}</span>
            </span>
          </button>
        ))}
      </div>
      <OtherNames onPick={create} />
      {/* A brand opened again starts from what is stored. */}
      <BrandSheet key={open ? `${open.id} ${open.version} ${open.nameAr}` : ""} brand={open} categories={categories} taken={["other", ...brands.map((b) => b.id)]}
        onClose={(saved) => {
          setOpen(null);
          if (saved) read.retry();
        }} />
    </div>
  );
}

/** What sellers typed because the brand was missing. */
function OtherNames({ onPick }: { onPick: (name: string) => void }) {
  const [asked, setAsked] = useState(false);
  const read = useRead(asked ? "staff other brands" : null, readOtherBrands);
  return (
    <Block title="ماركات كتبها البائعون">
      {!asked ? <button type="button" className={smallButton} onClick={() => setAsked(true)}>عرض ما كُتب في أحدث الإعلانات</button>
        : read.loading ? <Loading />
        : !read.value ? <Message icon={Smartphone} text={LOAD_FAILED} action={<Retry onClick={read.retry} />} />
        : !read.value.length ? <p className="text-sm text-slate-500 dark:text-slate-400">لا توجد أسماء في أحدث الإعلانات.</p>
        : (
          <>
            <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">اضغط اسماً لإضافته ماركة. الإعلانات القديمة تبقى كما كتبها أصحابها.</p>
            <div className="flex flex-wrap gap-2">
              {read.value.map((x) => <Chip key={x.name} selected={false} onClick={() => onPick(x.name)}><bdi>{x.name}</bdi> ({x.count})</Chip>)}
            </div>
          </>
        )}
    </Block>
  );
}

function BrandSheet({ brand, categories, taken, onClose }: { brand: EditBrand | null; categories: Category[]; taken: string[]; onClose: (saved: boolean) => void }) {
  const { user } = useAuth();
  const toast = useToast();
  const input = useRef<HTMLInputElement | null>(null);
  const [b, setB] = useState(brand);
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);
  if (!b || !user) return <Sheet open={false} title="" onClose={() => {}}>{null}</Sheet>;
  const change = (x: Partial<EditBrand>) => setB({ ...b, ...x });
  const save = async () => {
    setBusy(true);
    setErrors({});
    try {
      await saveBrand(user.uid, { ...b, id: b.version ? b.id : idFrom(b.nameEn, taken) }, file);
      toast.success("حُفظت الماركة");
      onClose(true);
    } catch (e) {
      if (e instanceof CallError) setErrors(e.fields);
      toast.error(errorMessage(e));
      setBusy(false);
    }
  };
  const logo = preview ?? b.logo;
  return (
    <Sheet open title={b.version ? b.nameAr : "ماركة جديدة"} onClose={() => onClose(false)} busy={busy}>
      <div className="space-y-4">
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {logo ? <img src={logo} alt="الشعار" className="h-16 w-16 rounded-2xl border border-slate-200 bg-white object-contain" /> : <Avatar name={b.nameEn || "?"} src="" />}
          <button type="button" className={smallButton} onClick={() => input.current?.click()}><ImagePlus size={15} /> {logo ? "تغيير الشعار" : "إضافة شعار"}</button>
          {logo && <button type="button" className={smallButton} onClick={() => (setFile(null), change({ logo: null }))}>إزالة</button>}
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" aria-label="شعار الماركة" onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) setFile(f);
            e.target.value = "";
          }} />
        </div>
        {errors.logo && <p role="alert" className="text-xs font-bold text-rose-600">تعذّر قبول هذه الصورة. اختر غيرها.</p>}
        <TextBox label="الاسم بالعربية" value={b.nameAr} onChange={(nameAr) => change({ nameAr })} error={errors.nameAr} />
        <TextBox label="الاسم بالإنجليزية" ltr value={b.nameEn} onChange={(nameEn) => change({ nameEn })} error={errors.nameEn ?? errors.id} />
        <div>
          <p className="label">تظهر في التصنيفات</p>
          <div className="flex flex-wrap gap-2">
            {categories.map((c) => {
              const on = b.categoryIds.includes(c.id);
              return <Chip key={c.id} selected={on} onClick={() => change({ categoryIds: on ? b.categoryIds.filter((id) => id !== c.id) : [...b.categoryIds, c.id] })}>{c.nameAr}</Chip>;
            })}
          </div>
          {errors.categoryIds && <p role="alert" className="mt-1 text-xs font-bold text-rose-600">{catalogError(errors.categoryIds)}</p>}
        </div>
        <NumberBox label="الترتيب" value={b.order} error={errors.order} onChange={(v) => change({ order: v ?? 0 })} />
        <Check label="تظهر للبائعين والمشترين" on={b.active} onChange={(active) => change({ active })} />
        <button type="button" className="btn-primary w-full" disabled={busy} onClick={save}>حفظ الماركة</button>
      </div>
    </Sheet>
  );
}
