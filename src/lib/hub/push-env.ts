/**
 * Web Push VAPID — 값은 로그에 넣지 마세요.
 * NEXT_PUBLIC_VAPID_PUBLIC_KEY 는 브라우저 구독용(공개).
 * VAPID_PRIVATE_KEY / VAPID_SUBJECT 는 서버 전용.
 */

export function getVapidPublicKey(): string | null {
  const v =
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim() ||
    process.env.VAPID_PUBLIC_KEY?.trim();
  return v || null;
}

export function getVapidPrivateKey(): string | null {
  const v = process.env.VAPID_PRIVATE_KEY?.trim();
  return v || null;
}

/** mailto: 또는 https URL — web-push subject */
export function getVapidSubject(): string {
  const v = process.env.VAPID_SUBJECT?.trim();
  if (v) return v;
  return "mailto:anyplan@me.com";
}

export function isWebPushConfigured(): boolean {
  return Boolean(getVapidPublicKey() && getVapidPrivateKey());
}
