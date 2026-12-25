"use client";
import { CommentList, ConnectLink } from "@/components/comments";
import { PageHead } from "@/components/ui";
import { useI18n } from "@/lib/i18n/client";
export default function Page() {
  const { t } = useI18n();
  return <><PageHead title={t("كل التعليقات", "Comments inbox")} note={t("كل تعليق وصل من حساباتك، وما حدث له.", "Every comment from your accounts, and what happened to it.")} />
    <CommentList empty={{ title: t("لم يصل أي تعليق بعد", "No comments yet"), text: t("تصل التعليقات الجديدة بعد ربط حساب وتفعيله. التعليقات الأقدم من الربط لا تظهر.", "New comments arrive once an account is connected and switched on. Comments from before that are not shown."), action: <ConnectLink /> }} /></>;
}
