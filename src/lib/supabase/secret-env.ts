import "server-only";

/**
 * 서버 전용 Secret / Service Role 헬퍼.
 * 브라우저·"use client"에서 import 하지 마세요.
 */

/** Secret / Service Role 키로 허용하는 env 이름 (우선순위 순) */
export const SUPABASE_SECRET_KEY_ENV_NAMES = [
  "SUPABASE_SECRET_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SECRET_KEY",
  "SERVICE_ROLE_KEY",
] as const;

function firstEnv(...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

function getSupabaseUrl(): string | undefined {
  return firstEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
}

/**
 * 서버 전용 Secret / Service Role 키 (멤버 초대 Auth Admin API).
 * NEXT_PUBLIC_ / 브라우저에는 절대 두지 않습니다.
 */
export function getSupabaseServiceRoleKey(): string | undefined {
  return firstEnv(...SUPABASE_SECRET_KEY_ENV_NAMES);
}

/** 초대 Admin API에 필요한 Secret / Service Role 키가 있는지 */
export function isServiceRoleConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseServiceRoleKey());
}

/** 어떤 Secret/Service Role env 이름이 잡혔는지 (값은 노출하지 않음) */
export function getSupabaseSecretKeyEnvName(): string | null {
  for (const name of SUPABASE_SECRET_KEY_ENV_NAMES) {
    if (process.env[name]?.trim()) return name;
  }
  return null;
}

/**
 * Secret 키 미설정 시 UI/API용 안내 (값·접두사 노출 없음).
 * 서버 응답·관리자 안내용. 클라 번들에 넣지 마세요.
 */
export function getMissingSecretKeyHint(purpose = "초대"): string {
  const found = getSupabaseSecretKeyEnvName();
  const names = SUPABASE_SECRET_KEY_ENV_NAMES.join(" / ");
  if (found) {
    return `${purpose}에는 Supabase URL도 필요합니다. Vercel Production에 SUPABASE_URL 또는 NEXT_PUBLIC_SUPABASE_URL 을 확인하세요.`;
  }
  return (
    `${purpose}에는 Supabase Secret 키(sb_secret_…)가 필요합니다. ` +
    `Vercel → Project → Settings → Environment Variables 에서 ` +
    `이름 정확히 SUPABASE_SECRET_KEY(권장) 또는 ${names} 로 Production 환경에 등록한 뒤 ` +
    `Deployments → 최신 Production → Redeploy 하세요. ` +
    `Preview만 넣었거나 Redeploy 전이면 이 오류가 납니다. ` +
    `(현재 런타임: Secret env 이름 없음)`
  );
}
