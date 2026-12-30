/**
 * 공개 env 재export (하위 호환).
 * 클라·브라우저: 이 파일 또는 public-env 만.
 * Secret: `@/lib/supabase/secret-env` (server-only) 를 직접 import.
 */

export {
  getHubUrl,
  getSiteUrl,
  getSupabaseKeyEnvName,
  getSupabasePublishableKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/public-env";
