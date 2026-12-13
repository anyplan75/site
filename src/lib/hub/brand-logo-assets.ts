/**
 * 문서함 회사 로고 4종 — PNG 미리보기·EPS 원본 경로.
 * 푸터 footer-icon-* 와 파일명 분리 (brand-download-*).
 * PNG는 원본 성격 유지(알파 투명이면 투명, 불투명 배경이면 그 배경 그대로).
 * 강제 전부 투명·색 반전 하지 않음.
 */

export const BRAND_LOGO_SLUGS = [
  "anyplan",
  "jmedia",
  "emlite",
  "live-on",
] as const;

export type BrandLogoSlug = (typeof BRAND_LOGO_SLUGS)[number];

/** 시드 UUID · mock id → 슬러그 */
const BRAND_LOGO_ID_TO_SLUG: Record<string, BrandLogoSlug> = {
  "a10a1000-0000-4000-8000-000000000001": "anyplan",
  "a10a1000-0000-4000-8000-000000000002": "jmedia",
  "a10a1000-0000-4000-8000-000000000003": "emlite",
  "a10a1000-0000-4000-8000-000000000004": "live-on",
  "d-logo-anyplan": "anyplan",
  "d-logo-jmedia": "jmedia",
  "d-logo-emlite": "emlite",
  "d-logo-live-on": "live-on",
};

const SLUG_SET = new Set<string>(BRAND_LOGO_SLUGS);

function slugFromFileOrUrl(value: string): BrandLogoSlug | null {
  const m = value
    .toLowerCase()
    .match(/brand-download-(anyplan|jmedia|emlite|live-on)\.(png|eps)\b/);
  if (!m) return null;
  const slug = m[1];
  return SLUG_SET.has(slug) ? (slug as BrandLogoSlug) : null;
}

/** 문서 id·파일명·URL로 회사 로고 슬러그 판별 */
export function resolveBrandLogoSlug(input: {
  id?: string;
  fileName?: string;
  url?: string;
  category?: string;
}): BrandLogoSlug | null {
  if (input.id && BRAND_LOGO_ID_TO_SLUG[input.id]) {
    return BRAND_LOGO_ID_TO_SLUG[input.id];
  }
  const fromFile = input.fileName ? slugFromFileOrUrl(input.fileName) : null;
  if (fromFile) return fromFile;
  const fromUrl = input.url ? slugFromFileOrUrl(input.url) : null;
  if (fromUrl) return fromUrl;
  return null;
}

export function brandLogoPngPath(slug: BrandLogoSlug): string {
  return `/brand/brand-download-${slug}.png`;
}

export function brandLogoEpsPath(slug: BrandLogoSlug): string {
  return `/brand/brand-download-${slug}.eps`;
}

export function brandLogoPngFileName(slug: BrandLogoSlug): string {
  return `brand-download-${slug}.png`;
}

export function brandLogoEpsFileName(slug: BrandLogoSlug): string {
  return `brand-download-${slug}.eps`;
}

/** 표시용 짧은 이름 (다운로드 안내) */
export const BRAND_LOGO_LABEL: Record<BrandLogoSlug, string> = {
  anyplan: "anyplan",
  jmedia: "jmedia",
  emlite: "emlite",
  "live-on": "live-on",
};
