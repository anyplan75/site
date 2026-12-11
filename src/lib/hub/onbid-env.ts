/**
 * 온비드(KAMCO) OpenAPI 키 — 값은 로그·응답·채팅에 넣지 마세요.
 * Vercel / Cursor Secrets / (.env.local) 에만 등록.
 *
 * 우선: ONBID_API_KEY
 * 폴백: NARAJANGTEO_API_KEY (동일 공공데이터포털 serviceKey 일 수 있음)
 */

export const ONBID_API_KEY_NAME = "ONBID_API_KEY" as const;
export const ONBID_FALLBACK_KEY_NAME = "NARAJANGTEO_API_KEY" as const;

export type OnbidKeySource =
  | typeof ONBID_API_KEY_NAME
  | typeof ONBID_FALLBACK_KEY_NAME
  | null;

function readEnvTrim(name: string): string | null {
  // Next/Vercel 서버 런타임 — 클라이언트 번들에 넣지 않음 (NEXT_PUBLIC_ 아님)
  const v = process.env[name]?.trim();
  return v || null;
}

/** 실제 호출에 쓸 키. 값은 호출부 밖·로그에 넣지 마세요. */
export function getOnbidApiKey(): string | null {
  return (
    readEnvTrim(ONBID_API_KEY_NAME) ??
    readEnvTrim(ONBID_FALLBACK_KEY_NAME) ??
    null
  );
}

export function getOnbidApiKeySource(): OnbidKeySource {
  if (readEnvTrim(ONBID_API_KEY_NAME)) return ONBID_API_KEY_NAME;
  if (readEnvTrim(ONBID_FALLBACK_KEY_NAME)) return ONBID_FALLBACK_KEY_NAME;
  return null;
}

export function isOnbidApiKeyConfigured(): boolean {
  return Boolean(getOnbidApiKey());
}

/** UI용 — 어느 env 이름으로 잡혔는지 (값 없음) */
export function onbidApiKeyStatusLabel(): string {
  const src = getOnbidApiKeySource();
  if (src === ONBID_API_KEY_NAME) return "등록됨";
  if (src === ONBID_FALLBACK_KEY_NAME) {
    return `등록됨 (${ONBID_FALLBACK_KEY_NAME} 공용)`;
  }
  return "미등록 — Vercel Production에 ONBID_API_KEY 추가 후 Redeploy";
}

/** @deprecated 샘플 mock 비활성 */
export function isOnbidMockMode(): boolean {
  return false;
}

export const ONBID_SECRET_NAMES = [
  ONBID_API_KEY_NAME,
  ONBID_FALLBACK_KEY_NAME,
  "CRON_SECRET",
] as const;
