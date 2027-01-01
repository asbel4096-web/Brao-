import { redirect } from "next/navigation";

/** نسب الصور صارت ضمن إعدادات مركز الوسائط. */
export default function MediaSettingsPage() {
  redirect("/admin/media?tab=settings");
}
