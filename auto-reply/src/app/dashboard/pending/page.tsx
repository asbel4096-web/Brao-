"use client";
import { CommentList } from "@/components/comments";
import { PageHead } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
const FIXED = { processingStatus: "awaiting_review" };
export default function Page() {
  const { t } = useI18n();
  return <><PageHead title={t("بانتظار موافقتك", "Pending approvals")} note={t("اقرأ التعليق، عدّل الرد إن لزم، ثم انشره أو ارفضه.", "Read the comment, change the reply if needed, then publish or reject it.")} />
    <CommentList fixed={FIXED} review empty={{ title: t("لا توجد ردود تنتظرك", "No replies are waiting"), text: t("تظهر هنا التعليقات التي تحتاج قرار شخص.", "Comments that need a person's decision appear here.") }} /></>;
}
