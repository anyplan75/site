/**
 * 온비드(KAMCO) OpenAPI 키 — 값은 로그·응답·채팅에 넣지 마세요.
 * Vercel / Cursor Secrets / (.env.local) 에만 등록.
 * 이름: ONBID_API_KEY · ONBID_MOCK_MODE
 */

export const ONBID_API_KEY_NAME = "ONBID_API_KEY" as const;
export const ONBID_MOCK_MODE_NAME = "ONBID_MOCK_MODE" as const;

export function getOnbidApiKey(): string | null {
  const v = process.env.ONBID_API_KEY?.trim();
  return v || null;
}

export function isOnbidApiKeyConfigured(): boolean {
  return Boolean(getOnbidApiKey());
}

/** @deprecated 샘플 mock 비활성. 키 없으면 skip, 키 있으면 실수집만. */
export function isOnbidMockMode(): boolean {
  return false;
}

/** UI·에러에 쓸 안내 (이름만) */
export const ONBID_SECRET_NAMES = [ONBID_API_KEY_NAME, "CRON_SECRET"] as const;
