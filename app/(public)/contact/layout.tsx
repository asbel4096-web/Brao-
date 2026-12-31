import { pageMetadata } from "@/lib/seo";

export const metadata = pageMetadata({
  title: "تواصل مع براتشو كار",
  description: "تواصل مع فريق براتشو كار: الدعم الفني، الإبلاغ عن مشكلة، الاقتراحات، وحسابات التواصل الرسمية.",
  path: "/contact",
});

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
