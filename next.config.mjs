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
  async redirects() {
    return [
      { source: "/listing/:id", destination: "/listings/:id", permanent: true },

      // مسارات التطبيق الداخلية → صفحات الموقع المقابلة.
      // عمداً لا تُحوَّل /wallet و/moderation/...: التحويلات تعمل قبل مسارات الصفحات، وللموقع
      // صفحات حقيقية هناك؛ إضافتها هنا تكسرها. (Deliberately NOT redirected: redirects run
      // before page routes, and the website has real pages at /wallet and /moderation/....)
      { source: "/trader/:uid", destination: "/traders/:uid", permanent: true },
      { source: "/friday-market/product/:id", destination: "/listings/:id", permanent: true },
      { source: "/chat/:id", destination: "/messages/:id", permanent: true },
      { source: "/stories/:uid", destination: "/traders/:uid", permanent: false },
      { source: "/category/:slug", destination: "/listings?category=:slug", permanent: true },
      { source: "/dealers", destination: "/traders", permanent: true },
      { source: "/edit-listing/:id", destination: "/my-listings/:id/edit", permanent: true },
      { source: "/reels", destination: "/", permanent: false },
      { source: "/reels/watch/:id", destination: "/", permanent: false },
      { source: "/reels/mine", destination: "/", permanent: false },
      { source: "/services", destination: "/categories", permanent: false },
      { source: "/oil-guide", destination: "/", permanent: false },
      { source: "/oil-guide/:path*", destination: "/", permanent: false },
      { source: "/my-cars", destination: "/notifications", permanent: false },
      { source: "/my-cars/:path*", destination: "/notifications", permanent: false },
      { source: "/dealer/appointments", destination: "/notifications", permanent: false },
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
    ];
  },
};

export default nextConfig;
