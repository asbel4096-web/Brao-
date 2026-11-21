"use client";

import Image from "next/image";
import { useState } from "react";

/**
 * 2026-11-21: غلاف الحساب الرسمي «براتشو الرسمي» — نفس تكوين التطبيق
 * (lib/features/official/presentation/official_cover.dart):
 *  - غلاف مرفوع (coverURL، الحقل الموجود أصلاً): الصورة بملء الإطار، والتصميم الافتراضي يظهر أثناء
 *    التحميل وعند تعذّره.
 *  - بلا غلاف: التصميم الافتراضي — صورة السيارة (public/brand/official-cover.jpg، الملف نفسه في
 *    التطبيق) + لمسة أزرق ملكي + تعتيم جهة الشعار + الشعار الفضي (bratsho-logo.png، مطابق لشعار
 *    التطبيق) + «سوق السيارات وقطع الغيار في ليبيا».
 * الشعار والعبارة أسفل جهة النهاية (يسار العربية) نسبةً إلى الإطار، فلا يُقصّان على أي مقاس ولا يتداخلان
 * مع الصورة الرمزية (جهة البداية) ولا مع الأزرار العلوية.
 */
export const OFFICIAL_COVER_DEFAULT = "/brand/official-cover.jpg";
export const OFFICIAL_COVER_TAGLINE = "سوق السيارات وقطع الغيار في ليبيا";

export function OfficialDefaultCover({
  branding = true,
  bottomClass = "bottom-10",
}: {
  branding?: boolean;
  /** المسافة السفلية للشعار (بطاقة المحتوى في الصفحة تتداخل مع أسفل الغلاف). */
  bottomClass?: string;
}) {
  return (
    <div className="absolute inset-0 overflow-hidden" dir="rtl">
      <Image
        src={OFFICIAL_COVER_DEFAULT}
        alt=""
        fill
        className="object-cover"
        sizes="(min-width: 768px) 768px, 100vw"
        priority
      />
      {/* لمسة أزرق ملكي موحّدة */}
      <div className="absolute inset-0 bg-[#1C389C]/10" />
      {/* تعتيم جهة الشعار (النهاية = اليسار) */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-black/20 to-transparent" />
      {/* تعتيم سفلي */}
      <div className="absolute inset-0 bg-gradient-to-b from-transparent from-50% to-black/40" />
      {branding && (
        <div className={`absolute left-4 flex flex-col items-end gap-1 sm:left-5 ${bottomClass}`}>
          <Image
            src="/brand/bratsho-logo.png"
            alt="Bratsho Car"
            width={539}
            height={200}
            className="h-10 w-auto sm:h-12"
          />
          <p className="text-[12px] font-bold text-white/90 [text-shadow:0_1px_6px_rgba(0,0,0,0.55)] sm:text-[13px]">
            {OFFICIAL_COVER_TAGLINE}
          </p>
        </div>
      )}
    </div>
  );
}

export function OfficialCover({
  coverUrl,
  branding = true,
  bottomClass,
}: {
  coverUrl?: string | null;
  branding?: boolean;
  bottomClass?: string;
}) {
  const url = (coverUrl || "").trim();
  if (!url) return <OfficialDefaultCover branding={branding} bottomClass={bottomClass} />;
  // مفتاح الرابط: حالة التحميل/الفشل تبدأ من جديد مع كل غلاف (الاستبدال من اللوحة يغيّر الرابط حيّاً).
  return <UploadedCover key={url} url={url} branding={branding} bottomClass={bottomClass} />;
}

function UploadedCover({
  url,
  branding,
  bottomClass,
}: {
  url: string;
  branding: boolean;
  bottomClass?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(false);
  return (
    <>
      {(failed || !loaded) && <OfficialDefaultCover branding={branding} bottomClass={bottomClass} />}
      {!failed && (
        <Image
          src={url}
          alt=""
          fill
          className={`object-cover transition-opacity duration-300 ${loaded ? "opacity-100" : "opacity-0"}`}
          sizes="(min-width: 768px) 768px, 100vw"
          priority
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
        />
      )}
    </>
  );
}
