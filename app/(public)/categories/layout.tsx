import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "كل الأقسام: سيارات وقطع غيار وورش ومعدات",
  description: "كل أقسام براتشو كار: سيارات وشاحنات ودراجات، قطع غيار وكماليات، ورش وخدمات صيانة، ومعدات وآليات في ليبيا.",
  path: "/categories",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
