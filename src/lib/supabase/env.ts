/**
 * Supabase 환경 변수 헬퍼.
 * 실제 비밀값은 코드에 넣지 않고 Cursor Secrets / Vercel env에만 둡니다.
 *
 * Vercel에 등록된 실제 이름까지 모두 허용:
 * - SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL
 * - PUBLISHABLE_KEY / SUPABASE_PUBLISHABLE_KEY / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 * - ANON_KEY / SUPABASE_ANON_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY
 * - SITE_URL / NEXT_PUBLIC_SITE_URL
 * - SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY / SECRET_KEY / SERVICE_ROLE_KEY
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

export function getSupabaseUrl(): string | undefined {
  return firstEnv(
    "NEXT_PUBLIC_SUPABASE_URL",
    "SUPABASE_URL",
  );
}

/**
 * 공개(Publishable/anon) 키.
 * 준님 Vercel Production 기준: PUBLISHABLE_KEY 만 있는 경우도 동작.
 */
export function getSupabasePublishableKey(): string | undefined {
  return firstEnv(
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
    "PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_ANON_KEY",
    "ANON_KEY",
    "NEXT_PUBLIC_PUBLISHABLE_KEY",
  );
}

/** 매직 링크·리다이렉트용 사이트 URL */
export function getSiteUrl(): string {
  return (
    firstEnv("NEXT_PUBLIC_SITE_URL", "SITE_URL") ?? "https://anyplan.me"
  );
}

/**
 * 서버 전용 Secret / Service Role 키 (멤버 초대 Auth Admin API).
 * 새 키 `sb_secret_…` 또는 Legacy JWT `service_role` 모두 가능.
 * NEXT_PUBLIC_ / 브라우저에는 절대 두지 않습니다. 코드에도 값을 넣지 않습니다.
 *
 * 허용 env 이름 (값 우선순위):
 * - SUPABASE_SECRET_KEY (공식 새 이름, 권장)
 * - SUPABASE_SERVICE_ROLE_KEY (기존·Legacy 호환)
 * - SECRET_KEY (Vercel 짧은 이름, PUBLISHABLE_KEY 와 동일 패턴)
 * - SERVICE_ROLE_KEY (짧은 Legacy 이름)
 */
export function getSupabaseServiceRoleKey(): string | undefined {
  return firstEnv(...SUPABASE_SECRET_KEY_ENV_NAMES);
}

/** URL·공개 키가 모두 있으면 Auth 연동 준비됨 */
export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublishableKey());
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
 * 런타임에 어떤 이름이 잡혔는지만 알려 Redeploy·오타 점검을 돕습니다.
 */
export function getMissingSecretKeyHint(purpose = "초대"): string {
  const found = getSupabaseSecretKeyEnvName();
  const names = SUPABASE_SECRET_KEY_ENV_NAMES.join(" / ");
  if (found) {
    // URL만 빠진 경우 — 허브 로그인이 되면 거의 없음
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

/** 어떤 공개 키 이름이 잡혔는지 (값은 노출하지 않음, 배너 진단용) */
export function getSupabaseKeyEnvName(): string | null {
  const names = [
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
    "SUPABASE_PUBLISHABLE_KEY",
    "PUBLISHABLE_KEY",
    "NEXT_PUBLIC_SUPABASE_ANON_KEY",
    "SUPABASE_ANON_KEY",
    "ANON_KEY",
    "NEXT_PUBLIC_PUBLISHABLE_KEY",
  ] as const;
  for (const name of names) {
    if (process.env[name]?.trim()) return name;
  }
  return null;
}
