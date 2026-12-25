"use client";
import { CommentList } from "@/components/comments";
import { PageHead } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
const FIXED = { processingStatus: "published" };
export default function Page() {
  const { t } = useI18n();
  return <><PageHead title={t("الردود المنشورة", "Published replies")} note={t("الردود الظاهرة الآن على فيسبوك وانستغرام.", "Replies that went out to Facebook and Instagram.")} />
    <CommentList fixed={FIXED} empty={{ title: t("لم يُنشر أي رد بعد", "No replies published yet"), text: t("يظهر الرد هنا بعد أن تؤكد ميتا نشره.", "A reply appears here once Meta confirms it was published.") }} /></>;
}
