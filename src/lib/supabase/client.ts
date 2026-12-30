import { createBrowserClient } from "@supabase/ssr";
import { supabaseAuthCookieOptions } from "@/lib/supabase/cookie-options";
import {
  getSupabasePublishableKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/public-env";

/** 브라우저(Client Component)용 Supabase 클라이언트 */
export function createBrowserSupabaseClient() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase 환경 변수가 없습니다. NEXT_PUBLIC_SUPABASE_URL 과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY 를 설정하세요.",
    );
  }

  return createBrowserClient(getSupabaseUrl()!, getSupabasePublishableKey()!, {
    cookieOptions: supabaseAuthCookieOptions,
  });
}
