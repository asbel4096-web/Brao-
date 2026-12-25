import type { Metadata, Viewport } from "next";
import { getLang } from "@/lib/i18n/server";
import { I18nProvider } from "@/lib/i18n/client";
import "./globals.css";

export async function generateMetadata(): Promise<Metadata> {
  const ar = (await getLang()) === "ar";
  return {
    title: { default: ar ? "براتشو للرد التلقائي" : "Bratsho Auto Reply", template: ar ? "%s | براتشو للرد التلقائي" : "%s | Bratsho Auto Reply" },
    description: ar ? "الرد على تعليقات صفحات فيسبوك وحسابات انستغرام المهنية من مكان واحد." : "Answer comments on Facebook Pages and Instagram professional accounts from one place.",
  };
}
export const viewport: Viewport = { themeColor: "#2048c5" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLang();
  return (
    <html lang={lang} dir={lang === "ar" ? "rtl" : "ltr"}>
      <body><I18nProvider lang={lang}>{children}</I18nProvider></body>
    </html>
  );
}
