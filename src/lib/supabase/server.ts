import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import {
  getSupabasePublishableKey,
  getSupabaseServiceRoleKey,
  getSupabaseUrl,
  isServiceRoleConfigured,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

function assertConfigured() {
  if (!isSupabaseConfigured()) {
    throw new Error(
      "Supabase 환경 변수가 없습니다. NEXT_PUBLIC_SUPABASE_URL 과 NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY(또는 ANON_KEY) 를 설정하세요.",
    );
  }
}

/** Server Component / Route Handler / Server Action용 클라이언트 (쿠키 세션) */
export async function createServerSupabaseClient() {
  assertConfigured();

  const cookieStore = await cookies();

  return createServerClient(getSupabaseUrl()!, getSupabasePublishableKey()!, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Server Component에서 쿠키 쓰기는 무시 — proxy가 세션 갱신을 담당합니다.
        }
      },
    },
  });
}

/**
 * 액세스 토큰을 Authorization 에 직접 붙인 클라이언트.
 * 쿠키 SSR 경로에서 PostgREST 로 JWT 가 안 넘어가 auth.uid()=null 이 되는 경우를 막습니다.
 */
export function createAuthedSupabaseClient(accessToken: string) {
  assertConfigured();

  return createClient(getSupabaseUrl()!, getSupabasePublishableKey()!, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}

/**
 * Auth Admin API용 클라이언트 (멤버 초대 등).
 * Secret(`sb_secret_…`) 또는 Legacy service_role 키는 서버 env에만 두고,
 * 이 함수 밖으로는 값을 넘기지 않습니다.
 */
export function createServiceRoleSupabaseClient() {
  if (!isServiceRoleConfigured()) {
    throw new Error(
      "Supabase Secret 키(SUPABASE_SECRET_KEY 또는 SUPABASE_SERVICE_ROLE_KEY)가 없습니다. Cursor Secrets / Vercel Environment Variables에만 등록하세요.",
    );
  }

  return createClient(getSupabaseUrl()!, getSupabaseServiceRoleKey()!, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  });
}
