/** app.anyplan.me — Smart 시리즈 소개 호스트 */

export const SMART_APPS_HOST = "app.anyplan.me";

/** Host / X-Forwarded-Host 값을 소문자 호스트명만 남깁니다. */
export function normalizeHost(raw: string | null | undefined): string {
  if (!raw) return "";
  return raw.split(",")[0]?.trim().toLowerCase().replace(/:\d+$/, "") ?? "";
}

export function isSmartAppsHost(raw: string | null | undefined): boolean {
  return normalizeHost(raw) === SMART_APPS_HOST;
}
