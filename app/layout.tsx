import type { Metadata, Viewport } from "next";
import "./globals.css";
import { AuthProvider } from "@/contexts/AuthContext";
import { AnalyticsProvider } from "@/components/analytics-provider";
import { ClarityProvider } from "@/components/clarity/clarity-provider";
import { ThemeProvider } from "@/contexts/ThemeContext";
import { ToastProvider } from "@/contexts/ToastContext";
import { ConfirmProvider } from "@/components/confirm-dialog";
import { ReferralFlowProvider } from "@/components/wallet/referral-flow-provider";
import { SiteHeader } from "@/components/site-header";
import { GuestGate } from "@/components/guest-gate";
import { MaintenanceGate } from "@/components/maintenance-gate";
import BottomNav from "@/components/bottom-nav";
import { SITE_URL, SITE_NAME, DEFAULT_TITLE, DEFAULT_DESCRIPTION, DEFAULT_OG_IMAGE } from "@/lib/seo";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: DEFAULT_TITLE,
    template: `%s | ${SITE_NAME}`,
  },
  description: DEFAULT_DESCRIPTION,
  // كل صفحة تشير إلى نفسها على النطاق الأساسي، بلا معاملات الرابط.
  alternates: { canonical: "./" },
  manifest: "/manifest.json",
  applicationName: SITE_NAME,
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: SITE_NAME,
  },
  formatDetection: { telephone: true },
  keywords: [
    "سيارات ليبيا",
    "سيارات للبيع",
    "سوق السيارات",
    "سيارات مستعملة",
    "قطع غيار",
    "شاحنات",
    "حافلات",
    "براتشو كار",
    "طرابلس",
    "بنغازي",
  ],
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [{ url: DEFAULT_OG_IMAGE, width: 1200, height: 630 }],
    locale: "ar_LY",
  },
  twitter: {
    card: "summary_large_image",
    title: DEFAULT_TITLE,
    description: DEFAULT_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE],
  },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, "max-image-preview": "large" },
  },
};

export const viewport: Viewport = {
  themeColor: "#0a1330",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  // ضروري: يفعّل env(safe-area-inset-*) على آيفون ذي النوتش/Dynamic Island
  // وأجهزة أندرويد ذات شريط الإيماءات. بدونه تكون كل قيم Safe Area = 0
  // ولا يعمل تبعيد الهيدر/المعرض/الشريط السفلي عن النوتش.
  viewportFit: "cover",
};

const noFlashScript = `
(function(){try{var t=localStorage.getItem('bratsho-theme');if(t==='dark')document.documentElement.classList.add('dark');}catch(e){}})();
`;

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ar" dir="rtl" suppressHydrationWarning data-clarity-mask="true">
      <head>
        <link rel="preconnect" href="https://firestore.googleapis.com" crossOrigin="" />
        <link rel="preconnect" href="https://firebasestorage.googleapis.com" crossOrigin="" />
        <link rel="preconnect" href="https://identitytoolkit.googleapis.com" crossOrigin="" />
        <link rel="dns-prefetch" href="https://lh3.googleusercontent.com" />
        <link rel="dns-prefetch" href="https://www.googleapis.com" />

        <script dangerouslySetInnerHTML={{ __html: noFlashScript }} />
      </head>
      <body>
        <ThemeProvider>
          <AuthProvider>
            <AnalyticsProvider />
            <ClarityProvider />
            <ToastProvider>
              <ConfirmProvider>
                <MaintenanceGate>
                  <ReferralFlowProvider />
                  <SiteHeader />
                  <main className="pb-20 md:pb-12">
                    <GuestGate>{children}</GuestGate>
                  </main>
                  <BottomNav />
                </MaintenanceGate>
              </ConfirmProvider>
            </ToastProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
