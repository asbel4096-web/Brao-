/**
 * Pages that need a sign-in (or are the sign-in): search engines may open them but must not list them.
 * Everything a guest cannot open according to lib/guest-access.ts is here; tests/seo checks it.
 */
const NOINDEX_SECTIONS = [
  "add-listing", "admin", "ads-manager", "alerts", "chat", "dealer", "dealer-verification", "electronics-plans", "electronics-promote", "favorites", "friday-market", "login",
  "messages", "moderation", "my-listings", "my-store", "office-package", "notifications", "ownership-proof", "p", "part-requests",
  "parts-finder", "pricing", "profile", "promote-property", "real-estate", "settings", "tow-trucks", "vehicle-report",
  "verification", "verify-phone", "wallet",
];
/** The same inside /electronics, whose other pages are public (lib/electronics/access.ts). */
const NOINDEX_ELECTRONICS = ["add", "edit", "mine", "favorites", "my-store", "stats", "deals"];
/** The same inside /parts (lib/parts-stores/access.ts). */
const NOINDEX_PARTS = ["my-store", "favorites"];
/** The same inside /delivery; the link of one order says so itself (lib/delivery/access.ts). */
const NOINDEX_DELIVERY = ["new", "orders", "driver"];
const NOINDEX = [{ key: "X-Robots-Tag", value: "noindex" }];

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,

  // ضغط الـ HTML/CSS/JS الناتج
  compress: true,

  // إزالة header غير ضروري
  poweredByHeader: false,

  // إزالة console.* من الإنتاج تلقائياً (يبقى console.error للأخطاء الحرجة).
  // يحفظ حجماً + يمنع تسرّب معلومات debug في المتصفح.
  compiler: {
    removeConsole:
      process.env.NODE_ENV === "production"
        ? { exclude: ["error"] }
        : false,
  },

  // تحسين الصور تلقائياً عبر Next/Image
  images: {
    // صيغ حديثة + أصغر حجماً (~30-50% توفير على JPEG)
    formats: ["image/avif", "image/webp"],
    // أحجام معقولة للجوال والديسكتوب
    deviceSizes: [360, 640, 750, 828, 1080, 1200, 1920],
    imageSizes: [80, 96, 128, 256, 384],
    // كاش طويل للصور المحسّنة (سنة)
    minimumCacheTTL: 60 * 60 * 24 * 365,
    remotePatterns: [
      {
        protocol: "https",
        hostname: "firebasestorage.googleapis.com",
        pathname: "/v0/b/**",
      },
      {
        protocol: "https",
        hostname: "lh3.googleusercontent.com",
        pathname: "/**",
      },
      {
        protocol: "https",
        hostname: "storage.googleapis.com",
        pathname: "/**",
      },
    ],
  },

  experimental: {
    // tree-shake للمكتبات الكبيرة (يحفظ ~100KB+ على bundles)
    optimizePackageImports: ["lucide-react", "framer-motion"],
  },

  // 2026-11-19: روابط المشاركة القديمة من التطبيق كانت بصيغة /listing/{id} (لا توجد
  // صفحة بهذا المسار) — تُحوَّل إلى صفحة الإعلان الصحيحة /listings/{id}.
  // F06: bratshocar.com/@{handle} is a showroom store page. A folder named "@x" would be a
  // Next parallel route, so the public path is rewritten to /store/{handle}.
  async rewrites() {
    return [{ source: "/@:handle", destination: "/store/:handle" }];
  },

  async redirects() {
    return [
      { source: "/listing/:id", destination: "/listings/:id", permanent: true },
    ];
  },

  // Security headers (أفضل ممارسة)
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Referrer-Policy",
            value: "strict-origin-when-cross-origin",
          },
          {
            key: "Permissions-Policy",
            value: "camera=(self), microphone=(self), geolocation=(self)",
          },
        ],
      },
      { source: `/:section(${NOINDEX_SECTIONS.join("|")})/:path*`, headers: NOINDEX },
      { source: `/electronics/:section(${NOINDEX_ELECTRONICS.join("|")})/:path*`, headers: NOINDEX },
      { source: `/parts/:section(${NOINDEX_PARTS.join("|")})/:path*`, headers: NOINDEX },
      { source: "/delivery", headers: NOINDEX },
      { source: `/delivery/:section(${NOINDEX_DELIVERY.join("|")})/:path*`, headers: NOINDEX },
      { source: "/service-providers/edit", headers: NOINDEX },
      // روابط الآيفون (Universal Links): الملف بلا امتداد، وApple تطلبه JSON.
      {
        source: "/.well-known/apple-app-site-association",
        headers: [{ key: "Content-Type", value: "application/json" }],
      },
    ];
  },
};

export default nextConfig;
