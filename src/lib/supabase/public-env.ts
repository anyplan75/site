/**
 * 브라우저·클라에 노출되어도 되는 Supabase/사이트 공개 설정만.
 * Secret / Service Role 이름·값은 여기 두지 마세요 → secret-env.ts
 */

function firstEnv(...keys: string[]): string | undefined {
  for (const key of keys) {
    const value = process.env[key]?.trim();
    if (value) return value;
  }
  return undefined;
}

export function getSupabaseUrl(): string | undefined {
  return firstEnv("NEXT_PUBLIC_SUPABASE_URL", "SUPABASE_URL");
}

/**
 * 공개(Publishable/anon) 키.
 * Vercel Production에 PUBLISHABLE_KEY 만 있어도 동작.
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

/** 공개 사이트 URL */
export function getSiteUrl(): string {
  return firstEnv("NEXT_PUBLIC_SITE_URL", "SITE_URL") ?? "https://anyplan.me";
}

/** 멤버 허브 공개 URL (매직 링크·초대·견적 인쇄 링크) */
export function getHubUrl(): string {
  return firstEnv("NEXT_PUBLIC_HUB_URL", "HUB_URL") ?? "https://hub.anyplan.me";
}

/** URL·공개 키가 모두 있으면 Auth 연동 준비됨 */
export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublishableKey());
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
