/** 호스트 이름 — Smart 소개·멤버 허브·공개 사이트 */

export const SMART_APPS_HOST = "app.anyplan.me";
export const HUB_HOST = "hub.anyplan.me";
export const PUBLIC_SITE_HOSTS = ["anyplan.me", "www.anyplan.me"] as const;

/** Host / X-Forwarded-Host 값을 소문자 호스트명만 남깁니다. */
export function normalizeHost(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.split(",")[0]?.trim().toLowerCase().replace(/:\d+$/, "") ?? "";
}

export function isSmartAppsHost(raw: string | null | undefined): boolean {
  return normalizeHost(raw) === SMART_APPS_HOST;
}

export function isHubHost(raw: string | null | undefined): boolean {
  return normalizeHost(raw) === HUB_HOST;
}

export function isPublicSiteHost(raw: string | null | undefined): boolean {
  const host = normalizeHost(raw);
  return (PUBLIC_SITE_HOSTS as readonly string[]).includes(host);
}

/** 로컬·미리보기에서는 허브를 같은 호스트의 `/hub`로 둡니다. */
export function isLocalOrPreviewHost(raw: string | null | undefined): boolean {
  const host = normalizeHost(raw);
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host.endsWith(".localhost") ||
    host.endsWith(".vercel.app")
  );
}

/**
 * 공개 사이트·Smart 소개 호스트의 `/hub`·로그인·Auth 는
 * 허브 호스트로 보냅니다. 로컬·미리보기는 보내지 않습니다.
 */
export function shouldRedirectHubSurfaceToHubHost(
  raw: string | null | undefined,
): boolean {
  const host = normalizeHost(raw);
  if (!host || isHubHost(host) || isLocalOrPreviewHost(host)) return false;
  return isPublicSiteHost(host) || isSmartAppsHost(host);
}

/** 허브 화면의 「공개 사이트」 링크. 허브 호스트에서는 루트가 허브라 공개 주소로 보냅니다. */
export function publicSiteHref(rawHost: string | null | undefined): string {
  return isHubHost(rawHost) ? "https://anyplan.me" : "/";
}

/** 허브 호스트에서 공개 랜딩 루트 대신 허브로 볼 경로 */
export function isHubSurfacePath(pathname: string): boolean {
  return (
    pathname === "/hub" ||
    pathname.startsWith("/hub/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/auth/")
  );
}
