/**
 * 나라장터 OpenAPI 키 — 값은 로그·응답·채팅에 넣지 마세요.
 * Vercel / Cursor Secrets / (.env.local) 에만 등록.
 * 이름: NARAJANGTEO_API_KEY
 */

export const NARAJANGTEO_API_KEY_NAME = "NARAJANGTEO_API_KEY" as const;

export function getNarajangteoApiKey(): string | null {
  const v = process.env.NARAJANGTEO_API_KEY?.trim();
  return v || null;
}

export function isNarajangteoApiKeyConfigured(): boolean {
  return Boolean(getNarajangteoApiKey());
}

/** UI·에러에 쓸 안내 (이름만) */
export const BIDDING_SECRET_NAMES = [NARAJANGTEO_API_KEY_NAME, "CRON_SECRET"] as const;
