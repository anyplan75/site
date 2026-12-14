/**
 * Supabase 환경 변수 헬퍼.
 * 실제 비밀값은 코드에 넣지 않고 Cursor Secrets / Vercel env에만 둡니다.
 *
 * Vercel에 등록된 실제 이름까지 모두 허용:
 * - SUPABASE_URL / NEXT_PUBLIC_SUPABASE_URL
 * - PUBLISHABLE_KEY / SUPABASE_PUBLISHABLE_KEY / NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
 * - ANON_KEY / SUPABASE_ANON_KEY / NEXT_PUBLIC_SUPABASE_ANON_KEY
 * - SITE_URL / NEXT_PUBLIC_SITE_URL
 * - SUPABASE_SECRET_KEY / SUPABASE_SERVICE_ROLE_KEY / SECRET_KEY
 */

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
 * - SUPABASE_SECRET_KEY (공식 새 이름)
 * - SUPABASE_SERVICE_ROLE_KEY (기존·Legacy 호환)
 * - SECRET_KEY (Vercel 짧은 이름, PUBLISHABLE_KEY 와 동일 패턴)
 */
export function getSupabaseServiceRoleKey(): string | undefined {
  return firstEnv(
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SECRET_KEY",
  );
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
  const names = [
    "SUPABASE_SECRET_KEY",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SECRET_KEY",
  ] as const;
  for (const name of names) {
    if (process.env[name]?.trim()) return name;
  }
  return null;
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
