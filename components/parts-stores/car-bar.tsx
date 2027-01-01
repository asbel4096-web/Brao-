"use client";

import { useState } from "react";
import { Car as CarIcon, ChevronDown, Loader2, X } from "lucide-react";
import { WalletSheetFrame as Sheet } from "@/components/wallet/wallet-sheet-frame";
import { useAuth } from "@/contexts/AuthContext";
import { useRead } from "@/hooks/electronics/use-electronics";
import { useCar, type ChosenCar } from "@/hooks/parts-stores/use-parts";
import { decodeVin, fetchMyCars } from "@/lib/parts-finder/client";
import { CAR_MODELS } from "@/lib/parts-stores/carModels";
import { brandName, carOf, modelName, type Car } from "@/lib/parts-stores/fit";
import { validateVin } from "@/lib/vin";

const labelOf = (c: Car) =>
  [c.brandId && brandName(c.brandId), c.brandId && c.modelId ? modelName(c.brandId, c.modelId) : c.model, c.year].filter(Boolean).join(" ");
/** `typed`: what to call a car whose maker is not in the list. */
function chosenOf(brand: string, model: string, year: number | null, typed: string): ChosenCar {
  const car = carOf(brand, model, year);
  return { car, label: (car.brandId && labelOf(car)) || typed };
}

/** «سيارتي»: the chosen car, or the way to choose one. */
export function CarBar() {
  const [car, choose] = useCar();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="flex max-w-2xl items-center rounded-2xl border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-900">
        <button type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl px-4 py-2 text-right focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-500">
          <CarIcon size={19} aria-hidden="true" className="shrink-0 text-brand-700 dark:text-brand-300" />
          {car ? (
            <span className="min-w-0 flex-1"><span className="block text-xs text-slate-500 dark:text-slate-400">سيارتي</span><bdi className="block break-words text-sm font-black text-slate-900 dark:text-white">{car.label}</bdi></span>
          ) : <span className="min-w-0 flex-1 text-sm font-bold text-slate-700 dark:text-slate-200">اختر سيارتك لترى ما يناسبها</span>}
          {car ? <span className="shrink-0 text-xs font-bold text-brand-700 dark:text-brand-300">تغيير</span> : <ChevronDown size={18} aria-hidden="true" className="shrink-0 text-slate-400" />}
        </button>
        {car && (
          <button type="button" onClick={() => choose(null)} aria-label="إلغاء اختيار السيارة" className="grid h-12 w-12 shrink-0 place-items-center text-slate-500"><X size={18} /></button>
        )}
      </div>
      <Sheet open={open} title="سيارتي" onClose={() => setOpen(false)}>
        <CarChoice onChosen={(c) => (choose(c), setOpen(false))} />
      </Sheet>
    </>
  );
}

const BRANDS = Object.entries(CAR_MODELS);
/** From the garage, by brand, model and year, or by the number of the chassis. */
function CarChoice({ onChosen }: { onChosen: (c: ChosenCar) => void }) {
  const uid = useAuth().user?.uid;
  const garage = useRead(uid ? `garage ${uid}` : null, () => fetchMyCars(uid as string)).value ?? [];
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [year, setYear] = useState("");
  const [vin, setVin] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const last = new Date().getFullYear() + 1;
  const decode = async () => {
    const check = validateVin(vin);
    if (!check.valid) return setProblem(check.reason ?? "رقم الهيكل غير صالح.");
    setProblem(null);
    setBusy(true);
    try {
      const d = await decodeVin(vin.trim().toUpperCase());
      onChosen(chosenOf(d.make, d.model, d.year, [d.make, d.model, d.year].filter(Boolean).join(" ")));
    } catch (e) {
      setProblem((e as Error).message);
    }
    setBusy(false);
  };
  return (
    <div className="space-y-6">
      {garage.length > 0 && (
        <section className="space-y-2">
          <h3 className="label mb-0">من «سياراتي»</h3>
          {garage.map((c) => {
            const name = [c.makeName, c.modelName, c.year].filter(Boolean).join(" ");
            return (
              <button key={c.id} type="button" onClick={() => onChosen(chosenOf(c.makeName, c.modelName, c.year, c.nickname || name))} className="btn-secondary w-full justify-start">
                <CarIcon size={18} aria-hidden="true" /> <bdi className="min-w-0 break-words">{name}</bdi>
              </button>
            );
          })}
        </section>
      )}
      <form className="space-y-3" onSubmit={(e) => {
        e.preventDefault();
        const car: Car = { brandId: brand, modelId: model || null, model: null, year: year ? Number(year) : null };
        if (brand) onChosen({ car, label: labelOf(car) });
      }}>
        <h3 className="label mb-0">{garage.length ? "أو اختر الماركة والموديل والسنة" : "اختر الماركة والموديل والسنة"}</h3>
        <select aria-label="الماركة" className="input" value={brand} onChange={(e) => (setBrand(e.target.value), setModel(""))}>
          <option value="">الماركة</option>
          {BRANDS.map(([id, b]) => <option key={id} value={id}>{b.names[0]}</option>)}
        </select>
        <select aria-label="الموديل" className="input" value={model} disabled={!brand} onChange={(e) => setModel(e.target.value)}>
          <option value="">الموديل</option>
          {(CAR_MODELS[brand]?.models ?? []).map((m) => <option key={m.id} value={m.id}>{m.names[0]}</option>)}
        </select>
        <select aria-label="السنة" className="input" value={year} onChange={(e) => setYear(e.target.value)}>
          <option value="">السنة</option>
          {Array.from({ length: last - 1979 }, (_, i) => <option key={i}>{last - i}</option>)}
        </select>
        <button type="submit" disabled={!brand} className="btn-primary w-full">اعرض ما يناسبها</button>
      </form>
      <form className="space-y-3" onSubmit={(e) => (e.preventDefault(), void decode())}>
        <label className="block">
          <span className="label">أو اكتب رقم الهيكل (VIN)</span>
          <input dir="ltr" className="input uppercase" maxLength={17} autoCapitalize="characters" autoComplete="off" spellCheck={false} value={vin}
            aria-invalid={problem !== null} aria-describedby="parts-vin-problem" onChange={(e) => (setVin(e.target.value), setProblem(null))} />
        </label>
        <p id="parts-vin-problem" role="alert" className="text-sm font-bold text-rose-700 empty:hidden dark:text-rose-300">{problem}</p>
        <button type="submit" disabled={busy || !vin.trim()} className="btn-secondary w-full">
          {busy ? <><Loader2 size={17} className="animate-spin" aria-hidden="true" /> جارٍ البحث…</> : "اعرف السيارة من الرقم"}
        </button>
      </form>
    </div>
  );
}
