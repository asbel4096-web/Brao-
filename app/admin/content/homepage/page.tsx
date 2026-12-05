"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Home,
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Eye,
  EyeOff,
  Upload,
  X,
  Save,
  Pencil,
  ListChecks,
  Image as ImageIcon,
  Layers,
} from "lucide-react";
import {
  ref as storageRef,
  uploadBytes,
  getDownloadURL,
} from "firebase/storage";
import { storage } from "@/lib/firebase";
import { useAdminRole } from "@/hooks/admin/use-admin-role";
import { useHomepageConfig } from "@/hooks/admin/use-homepage-config";
import { useBannerCampaigns } from "@/hooks/admin/use-banner-campaigns";
import { useToast } from "@/contexts/ToastContext";
import { useConfirm } from "@/components/confirm-dialog";
import { callableErrorText } from "@/lib/callable-error";
import {
  newBannerId,
  reorderBanners,
  saveBanner,
  setBannerState,
  type CampaignView,
  type StateOp,
} from "@/lib/banners/admin-client";
import {
  buildSavePayload,
  formOf,
  linkTextOf,
  moveInOrder,
  rebaseForm,
  type BannerForm,
} from "@/lib/banners/admin-payload";
import type { DisplayState } from "@/lib/banners/admin-types";
import {
  HOMEPAGE_SECTIONS,
  type HomepageSection,
} from "@/lib/cms/types";

/**
 * محرّر الصفحة الرئيسية:
 *  - بنرات (إضافة/حذف/تفعيل/ترتيب)
 *  - أقسام الصفحة (ترتيب + تفعيل/إخفاء)
 *  - إعلانات مميَّزة مختارة يدوياً (إضافة ID + إعادة ترتيب)
 *
 * كل قسم في tab/section منفصل لتجنّب الصفحة الطويلة جداً.
 */

const TABS = [
  { key: "banners", label: "البنرات", icon: ImageIcon },
  { key: "sections", label: "ترتيب الأقسام", icon: Layers },
  { key: "featured", label: "إعلانات مميَّزة", icon: ListChecks },
] as const;

type Tab = (typeof TABS)[number]["key"];

export default function HomepageEditorPage() {
  const { can } = useAdminRole();
  const [tab, setTab] = useState<Tab>("banners");

  if (!can("homepage.edit")) {
    return (
      <div className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-center text-sm font-bold text-rose-700 dark:border-rose-900/40 dark:bg-rose-900/20 dark:text-rose-300">
        لا تملك صلاحية تعديل الصفحة الرئيسية.
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <header className="flex items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-action-50 text-action-700 dark:bg-action-900/30 dark:text-action-300">
          <Home size={20} strokeWidth={2.2} />
        </div>
        <div>
          <h1 className="text-lg font-black text-slate-900 dark:text-white sm:text-xl">
            الصفحة الرئيسية
          </h1>
          <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400 sm:text-sm">
            تحكّم في البنرات والأقسام والإعلانات المميَّزة.
          </p>
        </div>
      </header>

      {/* Tabs */}
      <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[12px] font-black transition ${
                active
                  ? "bg-action-500 text-white shadow-sm"
                  : "border border-slate-200 bg-white text-slate-600 hover:border-action-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
              }`}
            >
              <Icon size={12} />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === "banners" && <BannersTab />}
      {tab === "sections" && <SectionsTab />}
      {tab === "featured" && <FeaturedTab />}
    </div>
  );
}

// ============================================================
// Banners Tab
// ============================================================

/*
 * البنرات حملات يحفظها الخادم عبر الدوال الأربع (adminBannerList / adminBannerSave /
 * adminBannerSetState / adminBannerReorder)، فلا كتابة مباشرة في Firestore من هنا.
 * الموقع يعرض الصورتين والعنوان والنص الفرعي والرابط والتاريخين (يوم كامل بتوقيت ليبيا)
 * والتفعيل والترتيب، ولا يمسّ الدول والأماكن والنقطة المهمة والمعلن.
 */

type ImageKind = "phone" | "wide";
type Slot = "inline" | "modal";

/** نموذج مفتوح. base = null لحملة لم تُحفظ بعد؛ id ثابت (تُرفع الصور تحته وتُعاد به المحاولة). */
interface OpenForm {
  id: string;
  base: CampaignView | null;
  values: BannerForm;
}

/** الطلب الجاري، وهو واحد فقط في كل مرة: حفظ، تفعيل، ترتيب، حذف، أو رفع صورة. */
interface Busy {
  kind: "save" | "state" | "order" | "delete" | "upload";
  id: string;
  image?: ImageKind;
}

/** بعد نجاح طلب يُبنى النموذج المفتوح من القائمة الجديدة. id = null: كل نموذج لحملة محفوظة. */
interface Pending {
  id: string | null;
  /** القيم المرسلة في الحفظ؛ null = قيم أساس النموذج. */
  was: BannerForm | null;
}

const STATE_LABELS: Record<DisplayState, string> = {
  draft: "مسودة",
  scheduled: "مجدول",
  running: "يعمل",
  ended: "منتهٍ",
  paused: "موقوف",
  archived: "محذوف",
};

const STATE_CHIP: Partial<Record<DisplayState, string>> = {
  running: "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300",
  scheduled: "bg-brand-50 text-brand-700 dark:bg-brand-900/30 dark:text-brand-300",
};
const STATE_CHIP_OTHER = "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300";

/** التفعيل: المسودة تُنشر، والمنشورة تُوقف مؤقتاً، والموقوفة تُستأنف. */
const SWITCH: Partial<Record<CampaignView["state"], { op: StateOp; done: string }>> = {
  draft: { op: "publish", done: "تم النشر ✓" },
  published: { op: "pause", done: "تم الإيقاف المؤقت" },
  paused: { op: "resume", done: "تم الاستئناف ✓" },
};

const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

/** homepage/banners/{id}/{phone|wide}_{ms}.{امتداد الملف}، ثم رابط التنزيل الذي يقبله الخادم. */
async function uploadBannerImage(id: string, kind: ImageKind, file: File): Promise<string> {
  const ext = /\.([A-Za-z0-9]{1,10})$/.exec(file.name)?.[1] ?? "jpg";
  const fileRef = storageRef(storage, `homepage/banners/${id}/${kind}_${Date.now()}.${ext}`);
  await uploadBytes(fileRef, file);
  return getDownloadURL(fileRef);
}

/** أخطاء الرفع ليست أخطاء دوال، فلا تمرّ على callableErrorText. */
function uploadErrorText(err: unknown): string {
  return (err as { code?: unknown } | null)?.code === "storage/unauthorized"
    ? "لا تملك صلاحية رفع الصور"
    : "تعذّر رفع الصورة. حاول مرة أخرى";
}

function BannersTab() {
  const { campaigns, orphans, loading, error, reload } = useBannerCampaigns();
  const toast = useToast();
  const confirm = useConfirm();
  // بنر جديد في أعلى التبويب، وتعديل بنر محفوظ في نافذة.
  const [inline, setInline] = useState<OpenForm | null>(null);
  const [modal, setModal] = useState<OpenForm | null>(null);
  const [busy, setBusy] = useState<Busy | null>(null);
  const busyRef = useRef(false);
  const pendingRef = useRef<Pending | null>(null);

  // reload() تنتهي قبل رندر القائمة الجديدة، فيُبنى النموذج هنا من قائمة هذا الرندر.
  useEffect(() => {
    const p = pendingRef.current;
    if (!p) return;
    pendingRef.current = null;
    const fresh = new Map(campaigns.map((c) => [c.id, c]));
    const rebuild = (f: OpenForm | null): OpenForm | null => {
      if (!f || (p.id === null ? !f.base : f.id !== p.id)) return f;
      const c = fresh.get(f.id);
      if (!c) return f;
      const values = rebaseForm(f.values, p.was ?? formOf(f.base), c);
      // تعارض: يبقى الأساس القديم، فيُرفض الحفظ التالي «تغيّر البانر منذ فتحته. أعد فتحه».
      return values ? { id: f.id, base: c, values } : f;
    };
    setInline(rebuild);
    setModal(rebuild);
  }, [campaigns]);

  const setForm = (slot: Slot, update: (f: OpenForm | null) => OpenForm | null) =>
    slot === "inline" ? setInline(update) : setModal(update);

  const begin = (b: Busy): boolean => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(b);
    return true;
  };
  const end = () => {
    busyRef.current = false;
    setBusy(null);
  };

  /**
   * طلب إلى الخادم. النجاح: رسالته، ثم يُبنى النموذج من القائمة الجديدة. الفشل: خطؤه، ويبقى
   * النموذج كما كُتب. وفي الحالتين تُعاد قراءة القائمة.
   */
  const run = async (b: Busy, call: () => Promise<{ done: string; pending: Pending | null }>) => {
    if (!begin(b)) return;
    pendingRef.current = null;
    try {
      const { done, pending } = await call();
      toast.success(done);
      pendingRef.current = pending;
    } catch (err) {
      toast.error(callableErrorText(err));
    } finally {
      await reload();
      end();
    }
  };

  const openNew = () => setInline({ id: newBannerId(), base: null, values: formOf(null) });

  const openEdit = (c: CampaignView) => setModal({ id: c.id, base: c, values: formOf(c) });

  const change = (slot: Slot, patch: Partial<BannerForm>) =>
    setForm(slot, (f) => (f ? { ...f, values: { ...f.values, ...patch } } : f));

  const pick = async (slot: Slot, kind: ImageKind, file: File | null) => {
    const f = slot === "inline" ? inline : modal;
    if (!file || !f) return;
    if (file.size > MAX_IMAGE_BYTES) {
      toast.warning(
        kind === "phone" ? "صورة الجوال كبيرة جداً (الحد 3MB)" : "الصورة كبيرة جداً (الحد 3MB)"
      );
      return;
    }
    if (!begin({ kind: "upload", id: f.id, image: kind })) return;
    try {
      const url = await uploadBannerImage(f.id, kind, file);
      const patch: Partial<BannerForm> =
        kind === "phone" ? { mobileImageUrl: url } : { imageUrl: url };
      setForm(slot, (cur) =>
        cur && cur.id === f.id ? { ...cur, values: { ...cur.values, ...patch } } : cur
      );
    } catch (err) {
      toast.error(uploadErrorText(err));
    } finally {
      end();
    }
  };

  const save = (slot: Slot) => {
    const f = slot === "inline" ? inline : modal;
    if (!f) return;
    const payload = buildSavePayload(f.base, f.values, f.id);
    void run({ kind: "save", id: f.id }, async () => {
      const res = await saveBanner(payload);
      // الجديدة: يُغلق نموذج الإضافة كما كان «إضافة» في التبويب القديم.
      if (!f.base) setInline((cur) => (cur?.id === f.id ? null : cur));
      return {
        done: !f.base && res.state === "published" ? "تم النشر ✓" : "تم الحفظ ✓",
        pending: f.base ? { id: f.id, was: f.values } : null,
      };
    });
  };

  const toggle = (c: CampaignView) => {
    const s = SWITCH[c.state];
    if (!s) return;
    void run({ kind: "state", id: c.id }, async () => {
      await setBannerState(c.id, s.op);
      return { done: s.done, pending: { id: c.id, was: null } };
    });
  };

  // حملة محفوظة: التفعيل يُرسل فوراً. جديدة: يُرسل مع الحفظ (publish).
  const switchForm = (slot: Slot, f: OpenForm) => {
    if (f.base) {
      toggle(f.base);
      return;
    }
    setForm(slot, (cur) =>
      cur && !cur.base
        ? { ...cur, values: { ...cur.values, enabled: !cur.values.enabled } }
        : cur
    );
  };

  const move = (c: CampaignView, dir: -1 | 1) => {
    const ids = campaigns.map((x) => x.id);
    const next = moveInOrder(ids, c.id, dir);
    if (next.every((id, i) => id === ids[i])) return;
    void run({ kind: "order", id: c.id }, async () => {
      await reorderBanners(next);
      return { done: "تم حفظ الترتيب ✓", pending: { id: null, was: null } };
    });
  };

  const handleDelete = async (c: CampaignView) => {
    if (busyRef.current) return;
    const ok = await confirm({
      title: "حذف البنر؟",
      message: "سينتقل البانر إلى «المحذوفة» في لوحة التطبيق. متابعة؟",
      confirmLabel: "حذف",
      tone: "danger",
    });
    if (!ok) return;
    void run({ kind: "delete", id: c.id }, async () => {
      await setBannerState(c.id, "archive");
      setInline((f) => (f?.id === c.id ? null : f));
      setModal((f) => (f?.id === c.id ? null : f));
      return { done: "نُقل إلى المحذوفة", pending: null };
    });
  };

  const working = busy !== null;

  return (
    <div className="space-y-3">
      {/* Add new */}
      {!inline ? (
        <button
          type="button"
          onClick={openNew}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-sm font-black text-slate-600 transition hover:border-action-400 hover:text-action-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
        >
          <Plus size={16} />
          إضافة بنر جديد
        </button>
      ) : (
        <CampaignForm
          variant="inline"
          form={inline}
          busy={busy}
          onChange={(patch) => change("inline", patch)}
          onPick={(kind, file) => pick("inline", kind, file)}
          onToggle={() => switchForm("inline", inline)}
          onSave={() => save("inline")}
          onClose={() => setInline(null)}
        />
      )}

      {/* Banners list */}
      {loading ? (
        <div className="space-y-2">
          {[...Array(2)].map((_, i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-slate-100 dark:bg-slate-900"
            />
          ))}
        </div>
      ) : (
        <>
          {error && (
            <p className="text-center text-xs font-bold text-rose-600 dark:text-rose-400">
              {error}
            </p>
          )}

          {campaigns.length === 0 && orphans.length === 0 && !error && (
            <p className="text-center text-xs text-slate-500 dark:text-slate-400">
              لا توجد بنرات بعد
            </p>
          )}

          {campaigns.length > 0 && (
            <div className="space-y-2">
              {campaigns.map((c, idx) => {
                const on = c.state === "published";
                const link = linkTextOf(c.destination);
                return (
                  <article
                    key={c.id}
                    className={`flex items-center gap-3 rounded-2xl border bg-white p-3 dark:bg-slate-900 ${
                      on
                        ? "border-slate-200 dark:border-slate-800"
                        : "border-slate-200 opacity-60 dark:border-slate-800"
                    }`}
                  >
                    <BannerThumb src={c.imageUrl || c.mobileImageUrl} alt={c.title || ""} />
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {c.title && (
                          <p className="min-w-0 truncate text-sm font-black text-slate-900 dark:text-white">
                            {c.title}
                          </p>
                        )}
                        <span
                          className={`shrink-0 rounded-full px-2 py-0.5 text-[9px] font-black ${
                            STATE_CHIP[c.displayState] ?? STATE_CHIP_OTHER
                          }`}
                        >
                          {STATE_LABELS[c.displayState]}
                        </span>
                      </div>
                      {c.subtitle && (
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {c.subtitle}
                        </p>
                      )}
                      {link && (
                        <p className="mt-0.5 truncate font-mono text-[10px] text-brand-700 dark:text-brand-300" dir="ltr">
                          {link}
                        </p>
                      )}
                    </div>
                    <div className="flex shrink-0 flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => move(c, -1)}
                        disabled={idx === 0 || working}
                        aria-label="رفع"
                        className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        type="button"
                        onClick={() => move(c, 1)}
                        disabled={idx === campaigns.length - 1 || working}
                        aria-label="نزول"
                        className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        <ArrowDown size={12} />
                      </button>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => openEdit(c)}
                        disabled={inline?.id === c.id}
                        aria-label="تعديل"
                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-brand-50 hover:text-brand-600 disabled:opacity-30 dark:hover:bg-brand-900/20"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        onClick={() => toggle(c)}
                        disabled={working}
                        aria-label={on ? "إخفاء" : "إظهار"}
                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                      >
                        {on ? <Eye size={14} /> : <EyeOff size={14} />}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(c)}
                        disabled={working}
                        aria-label="حذف"
                        className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30 dark:hover:bg-rose-900/20"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* بانرات قديمة بلا حملة: للعرض فقط */}
          {orphans.length > 0 && (
            <section className="space-y-2">
              <div className="px-1 pt-2">
                <h3 className="text-xs font-black text-slate-700 dark:text-slate-300">
                  خارج النظام
                </h3>
                <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  بانرات قديمة تُضمّ إلى النظام عند الترحيل
                </p>
              </div>
              {orphans.map((o) => (
                <article
                  key={o.id}
                  className={`flex items-center gap-3 rounded-2xl border bg-white p-3 dark:bg-slate-900 ${
                    o.active === true
                      ? "border-slate-200 dark:border-slate-800"
                      : "border-slate-200 opacity-60 dark:border-slate-800"
                  }`}
                >
                  <BannerThumb src={o.imageUrl || o.mobileImageUrl} alt={o.title || ""} />
                  <div className="min-w-0 flex-1">
                    {o.title && (
                      <p className="truncate text-sm font-black text-slate-900 dark:text-white">
                        {o.title}
                      </p>
                    )}
                    {o.link && (
                      <p className="mt-0.5 truncate font-mono text-[10px] text-brand-700 dark:text-brand-300" dir="ltr">
                        {o.link}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </section>
          )}
        </>
      )}

      {/* ===== نافذة تعديل بانر ===== */}
      {modal && (
        <CampaignForm
          variant="modal"
          form={modal}
          busy={busy}
          onChange={(patch) => change("modal", patch)}
          onPick={(kind, file) => pick("modal", kind, file)}
          onToggle={() => switchForm("modal", modal)}
          onSave={() => save("modal")}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}

function BannerThumb({ src, alt }: { src?: string; alt: string }) {
  return (
    <div className="relative h-16 w-24 shrink-0 overflow-hidden rounded-xl bg-slate-100 dark:bg-slate-800">
      {src && <Image src={src} alt={alt} fill sizes="96px" className="object-cover" />}
    </div>
  );
}

/** نموذج البنر: جديد في أعلى التبويب (inline)، أو تعديل محفوظ في نافذة (modal). */
function CampaignForm({
  variant,
  form,
  busy,
  onChange,
  onPick,
  onToggle,
  onSave,
  onClose,
}: {
  variant: Slot;
  form: OpenForm;
  busy: Busy | null;
  onChange: (patch: Partial<BannerForm>) => void;
  onPick: (kind: ImageKind, file: File | null) => void;
  onToggle: () => void;
  onSave: () => void;
  onClose: () => void;
}) {
  const modal = variant === "modal";
  const { base, values } = form;
  const working = busy !== null;
  const mine = busy !== null && busy.id === form.id;
  const saving = mine && busy.kind === "save";
  const switching = mine && busy.kind === "state";
  const uploading = mine && busy.kind === "upload" ? busy.image : undefined;
  // المحفوظة: حالتها المخزّنة؛ الجديدة: ما يُرسل مع الحفظ.
  const on = base ? base.state === "published" : values.enabled;
  // المحفوظة بلا تغيير: لا شيء يُحفظ.
  const changed =
    !base ||
    Object.keys(buildSavePayload(base, values, form.id)).some(
      (k) => k !== "id" && k !== "expectedUpdatedAt"
    );
  const field = `w-full rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-action-400 dark:border-slate-700 ${
    modal ? "dark:bg-slate-800" : "dark:bg-slate-900"
  }`;
  const caption = "mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400";

  const fields = (
    <div className="space-y-2">
      <ImagePicker
        label="صورة الهاتف (مطلوبة)"
        main
        url={values.mobileImageUrl}
        uploading={uploading === "phone"}
        disabled={working}
        modal={modal}
        onPick={(file) => onPick("phone", file)}
      />
      <ImagePicker
        label="الصورة العريضة للحاسوب (اختيارية)"
        url={values.imageUrl}
        uploading={uploading === "wide"}
        disabled={working}
        modal={modal}
        onPick={(file) => onPick("wide", file)}
      />
      <div className={modal ? "space-y-2" : "grid grid-cols-1 gap-2 sm:grid-cols-2"}>
        <input
          type="text"
          value={values.title}
          onChange={(e) => onChange({ title: e.target.value })}
          placeholder={modal ? "العنوان" : "العنوان (اختياري)"}
          maxLength={60}
          className={field}
        />
        <input
          type="text"
          value={values.subtitle}
          onChange={(e) => onChange({ subtitle: e.target.value })}
          placeholder={modal ? "نص فرعي" : "نص فرعي (اختياري)"}
          maxLength={100}
          className={field}
        />
      </div>
      <input
        type="text"
        value={values.linkText}
        onChange={(e) => onChange({ linkText: e.target.value })}
        placeholder={modal ? "رابط عند الضغط" : "رابط عند الضغط (اختياري) - مثلاً /categories"}
        dir="ltr"
        className={field}
      />
      {/* تواريخ العرض: يوم كامل بتوقيت ليبيا */}
      <div className={`grid gap-2 ${modal ? "grid-cols-2" : "grid-cols-1 sm:grid-cols-2"}`}>
        <label className="block">
          <span className={caption}>{modal ? "تاريخ البدء" : "تاريخ البدء (اختياري)"}</span>
          <input
            type="date"
            value={values.startDay}
            onChange={(e) => onChange({ startDay: e.target.value })}
            className={field}
          />
        </label>
        <label className="block">
          <span className={caption}>{modal ? "تاريخ الانتهاء" : "تاريخ الانتهاء (اختياري)"}</span>
          <input
            type="date"
            value={values.endDay}
            onChange={(e) => onChange({ endDay: e.target.value })}
            className={field}
          />
        </label>
      </div>
      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-xs font-black text-slate-700 dark:text-slate-300">التفعيل</span>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-label="التفعيل"
          onClick={onToggle}
          disabled={working}
          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition disabled:opacity-50 ${
            on ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700"
          }`}
        >
          <span
            className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition ${
              on ? "-translate-x-6" : "-translate-x-1"
            }`}
          />
          {switching && (
            <span className="absolute inset-0 grid place-items-center">
              <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
            </span>
          )}
        </button>
      </div>
    </div>
  );

  if (!modal) {
    return (
      <div className="rounded-2xl border border-action-200 bg-action-50/30 p-4 dark:border-action-900/40 dark:bg-action-900/10">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 dark:text-white">
            {base ? "تعديل البنر" : "بنر جديد"}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="grid h-7 w-7 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={14} />
          </button>
        </div>

        {fields}

        <div className="mt-3 flex justify-end">
          <button
            type="button"
            onClick={onSave}
            disabled={working || !changed}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-action-500 px-4 text-xs font-black text-white shadow-sm transition hover:bg-action-600 disabled:opacity-50"
          >
            {saving ? (
              <>
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                جارٍ الحفظ…
              </>
            ) : (
              <>
                <Save size={12} />
                {base ? "حفظ" : "إضافة"}
              </>
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl dark:bg-slate-900"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            تعديل البنر
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X size={16} />
          </button>
        </div>

        {fields}

        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-2xl border border-slate-200 px-4 py-2 text-xs font-black text-slate-600 dark:border-slate-700 dark:text-slate-300"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onSave}
            disabled={working || !changed}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-action-500 px-4 py-2 text-xs font-black text-white transition hover:bg-action-600 disabled:opacity-50"
          >
            {saving ? (
              <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white border-t-transparent" />
            ) : (
              <Save size={12} />
            )}
            {saving ? "جارٍ الحفظ…" : "حفظ"}
          </button>
        </div>
      </div>
    </div>
  );
}

function ImagePicker({
  label,
  main = false,
  url,
  uploading,
  disabled,
  modal,
  onPick,
}: {
  label: string;
  /** الصورة الأولى في نموذج الإضافة: الأكبر، كما في التبويب القديم. */
  main?: boolean;
  url: string;
  uploading: boolean;
  disabled: boolean;
  modal: boolean;
  onPick: (file: File | null) => void;
}) {
  // شكل التبويب القديم: الرئيسي والثانوي في نموذج الإضافة، وصورة نافذة التعديل.
  const look = modal
    ? { zone: "p-3 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-400", icon: 14, w: 300, h: 120 }
    : main
      ? { zone: "p-6 text-sm text-slate-600 dark:bg-slate-900 dark:text-slate-300", icon: 16, w: 400, h: 150 }
      : { zone: "p-4 text-xs text-slate-500 dark:bg-slate-900 dark:text-slate-400", icon: 14, w: 200, h: 100 };
  return (
    <div>
      <span className="mb-1 block text-[11px] font-bold text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <label
        className={`flex cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-white font-bold transition hover:border-action-400 dark:border-slate-700 ${look.zone}`}
      >
        {uploading ? (
          <>
            <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-slate-400 border-t-transparent" />
            <span>جارٍ الرفع…</span>
          </>
        ) : url ? (
          <Image
            src={url}
            alt={label}
            width={look.w}
            height={look.h}
            className="rounded-xl object-contain"
            unoptimized
          />
        ) : (
          <>
            <Upload size={look.icon} />
            <span>{modal ? "تغيير الصورة (اختياري)" : "اختر صورة (حتى 3MB)"}</span>
          </>
        )}
        <input
          type="file"
          accept="image/*"
          className="hidden"
          disabled={disabled}
          onChange={(e) => {
            onPick(e.target.files?.[0] || null);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}

// ============================================================
// Sections Tab
// ============================================================
function SectionsTab() {
  const { config, save, saving } = useHomepageConfig();
  const toast = useToast();

  const move = async (key: HomepageSection, direction: 1 | -1) => {
    const order = [...config.sectionsOrder];
    const idx = order.indexOf(key);
    if (idx === -1) return;
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= order.length) return;
    [order[idx], order[newIdx]] = [order[newIdx], order[idx]];
    try {
      await save({ sectionsOrder: order });
    } catch (err: any) {
      toast.error(err?.message || "فشل التحديث");
    }
  };

  const toggle = async (key: HomepageSection) => {
    const enabled = config.enabledSections.includes(key);
    const next = enabled
      ? config.enabledSections.filter((s) => s !== key)
      : [...config.enabledSections, key];
    try {
      await save({ enabledSections: next });
    } catch (err: any) {
      toast.error(err?.message || "فشل التحديث");
    }
  };

  return (
    <div className="space-y-2">
      <p className="px-1 text-[11px] text-slate-500 dark:text-slate-400">
        رتّبي الأقسام بالأسهم. يمكن إخفاء قسم دون حذفه.
      </p>
      {config.sectionsOrder.map((key, idx) => {
        const meta = HOMEPAGE_SECTIONS.find((s) => s.key === key);
        const enabled = config.enabledSections.includes(key);
        return (
          <div
            key={key}
            className={`flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900 ${
              !enabled ? "opacity-60" : ""
            }`}
          >
            <span className="grid h-7 w-7 place-items-center rounded-lg bg-slate-100 text-[11px] font-black text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              {idx + 1}
            </span>
            <p className="flex-1 text-sm font-black text-slate-900 dark:text-white">
              {meta?.label || key}
            </p>
            <button
              type="button"
              onClick={() => toggle(key)}
              disabled={saving}
              aria-label={enabled ? "إخفاء" : "إظهار"}
              className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-100 disabled:opacity-50 dark:hover:bg-slate-800"
            >
              {enabled ? <Eye size={14} /> : <EyeOff size={14} />}
            </button>
            <div className="flex flex-col gap-1">
              <button
                type="button"
                onClick={() => move(key, -1)}
                disabled={idx === 0 || saving}
                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
              >
                <ArrowUp size={12} />
              </button>
              <button
                type="button"
                onClick={() => move(key, 1)}
                disabled={idx === config.sectionsOrder.length - 1 || saving}
                className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
              >
                <ArrowDown size={12} />
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ============================================================
// Featured Listings Tab
// ============================================================
function FeaturedTab() {
  const { config, save, saving } = useHomepageConfig();
  const toast = useToast();
  const [newId, setNewId] = useState("");

  const addId = async () => {
    const id = newId.trim();
    if (!id) return;
    if (config.featuredListings.includes(id)) {
      toast.warning("هذا الإعلان موجود في القائمة");
      return;
    }
    try {
      await save({ featuredListings: [...config.featuredListings, id] });
      setNewId("");
    } catch (err: any) {
      toast.error(err?.message || "فشل الحفظ");
    }
  };

  const removeId = async (id: string) => {
    try {
      await save({
        featuredListings: config.featuredListings.filter((x) => x !== id),
      });
    } catch (err: any) {
      toast.error(err?.message || "فشل الحفظ");
    }
  };

  const move = async (id: string, direction: 1 | -1) => {
    const arr = [...config.featuredListings];
    const idx = arr.indexOf(id);
    const newIdx = idx + direction;
    if (newIdx < 0 || newIdx >= arr.length) return;
    [arr[idx], arr[newIdx]] = [arr[newIdx], arr[idx]];
    try {
      await save({ featuredListings: arr });
    } catch (err: any) {
      toast.error(err?.message || "فشل الحفظ");
    }
  };

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
        <p className="text-xs font-black text-slate-700 dark:text-slate-300">
          أضيفي إعلاناً
        </p>
        <p className="mt-1 text-[10px] text-slate-500 dark:text-slate-400">
          انسخي الـID من رابط الإعلان (مثلاً <span className="font-mono" dir="ltr">/listings/abc123</span> → الـID هو <span className="font-mono">abc123</span>)
        </p>
        <div className="mt-2 flex gap-2">
          <input
            type="text"
            value={newId}
            onChange={(e) => setNewId(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !saving && addId()}
            placeholder="معرّف الإعلان"
            dir="ltr"
            className="flex-1 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-sm font-mono outline-none focus:border-action-400 dark:border-slate-700 dark:bg-slate-900"
          />
          <button
            type="button"
            onClick={addId}
            disabled={saving || !newId.trim()}
            className="inline-flex h-10 items-center gap-1.5 rounded-2xl bg-action-500 px-4 text-xs font-black text-white shadow-sm transition hover:bg-action-600 disabled:opacity-50"
          >
            <Plus size={14} />
            إضافة
          </button>
        </div>
      </div>

      {config.featuredListings.length === 0 ? (
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          لا توجد إعلانات مميَّزة بعد
        </p>
      ) : (
        <div className="space-y-2">
          {config.featuredListings.map((id, idx) => (
            <div
              key={id}
              className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
            >
              <span className="grid h-7 w-7 place-items-center rounded-lg bg-action-100 text-[11px] font-black text-action-700 dark:bg-action-900/30 dark:text-action-300">
                {idx + 1}
              </span>
              <Link
                href={`/listings/${id}`}
                target="_blank"
                rel="noopener"
                className="flex-1 truncate font-mono text-sm font-bold text-brand-700 hover:underline dark:text-brand-300"
                dir="ltr"
              >
                {id}
              </Link>
              <div className="flex flex-col gap-1">
                <button
                  type="button"
                  onClick={() => move(id, -1)}
                  disabled={idx === 0 || saving}
                  className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                >
                  <ArrowUp size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => move(id, 1)}
                  disabled={idx === config.featuredListings.length - 1 || saving}
                  className="grid h-6 w-6 place-items-center rounded text-slate-400 hover:bg-slate-100 disabled:opacity-30 dark:hover:bg-slate-800"
                >
                  <ArrowDown size={12} />
                </button>
              </div>
              <button
                type="button"
                onClick={() => removeId(id)}
                disabled={saving}
                aria-label="حذف"
                className="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-900/20"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
