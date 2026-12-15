import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // 프로덕션 브라우저 소스맵 비활성 (앱 보호)
  productionBrowserSourceMaps: false,
  compiler: {
    // 프로덕션에서 console.log/debug/info 제거 (error·warn 유지)
    removeConsole: process.env.NODE_ENV === "production"
      ? { exclude: ["error", "warn"] }
      : false,
  },
  experimental: {
    // 허브 문서 실파일 업로드 (Storage 25MB + multipart 여유)
    serverActions: {
      bodySizeLimit: "28mb",
    },
  },
  async headers() {
    // 문서함용 브랜드 자산 — PNG는 미리보기(img) + <a download>, EPS는 강제 저장
    const cache = {
      key: "Cache-Control",
      value: "public, max-age=86400, stale-while-revalidate=604800",
    } as const;
    const pngs = [
      "brand-download-anyplan.png",
      "brand-download-jmedia.png",
      "brand-download-emlite.png",
      "brand-download-live-on.png",
    ] as const;
    const epss = [
      "brand-download-anyplan.eps",
      "brand-download-jmedia.eps",
      "brand-download-emlite.eps",
      "brand-download-live-on.eps",
    ] as const;
    return [
      ...pngs.map((file) => ({
        source: `/brand/${file}`,
        headers: [cache],
      })),
      ...epss.map((file) => ({
        source: `/brand/${file}`,
        headers: [
          {
            key: "Content-Disposition",
            value: `attachment; filename="${file}"`,
          },
          cache,
        ],
      })),
    ];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
