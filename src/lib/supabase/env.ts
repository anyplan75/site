/**
 * Supabase 환경 변수 헬퍼.
 * 실제 비밀값은 코드에 넣지 않고 Cursor Secrets / Vercel env에만 둡니다.
 */

export function getSupabaseUrl(): string | undefined {
  const value = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  return value || undefined;
}

/** 새 이름(publishable) 우선, 예전 anon 키도 허용 */
export function getSupabasePublishableKey(): string | undefined {
  const value =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return value || undefined;
}

/** URL·공개 키가 모두 있으면 Auth 연동 준비됨 */
export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabasePublishableKey());
}
