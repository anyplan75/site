import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    // 허브 문서 실파일 업로드 (Storage 25MB + multipart 여유)
    serverActions: {
      bodySizeLimit: "28mb",
    },
  },
  async headers() {
    // 문서함용 브랜드 PNG — 바로 저장(푸터 footer-icon-* 와 파일명 분리)
    const downloadPngs = [
      "brand-download-anyplan.png",
      "brand-download-jmedia.png",
      "brand-download-emlite.png",
      "brand-download-live-on.png",
    ] as const;
    return downloadPngs.map((file) => ({
      source: `/brand/${file}`,
      headers: [
        {
          key: "Content-Disposition",
          value: `attachment; filename="${file}"`,
        },
        {
          key: "Cache-Control",
          value: "public, max-age=86400, stale-while-revalidate=604800",
        },
      ],
    }));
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
