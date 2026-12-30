import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseAuthCookieOptions } from "@/lib/supabase/cookie-options";
import {
  getSupabasePublishableKey,
  getSupabaseUrl,
  isSupabaseConfigured,
} from "@/lib/supabase/env";

/** 리다이렉트 응답에 갱신된 세션 쿠키·캐시 헤더를 복사 */
function copySessionOnto(
  target: NextResponse,
  from: NextResponse,
): NextResponse {
  from.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie.name, cookie.value);
  });
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) target.headers.set(header, value);
  }
  return target;
}

/**
 * /hub* 보호 + 세션 쿠키 갱신.
 * 시크릿이 없으면 Auth 게이트를 건너뛰고 개발용 mock 허브를 허용합니다.
 * `asHubPath`: 허브 호스트 루트(`/`)를 `/hub`와 같이 보호합니다.
 */
export async function updateSession(
  request: NextRequest,
  options?: { asHubPath?: boolean },
) {
  const pathname = request.nextUrl.pathname;
  const isHubPath =
    Boolean(options?.asHubPath) ||
    pathname === "/hub" ||
    pathname.startsWith("/hub/");
  const isLoginPath = pathname === "/login" || pathname.startsWith("/login/");
  const isAuthPath = pathname.startsWith("/auth/");

  if (!isSupabaseConfigured()) {
    // Auth 미설정: 허브는 mock 역할로 열어 두고, 로그인 페이지는 안내만
    return NextResponse.next({ request });
  }

  let supabaseResponse = NextResponse.next({ request });

  const supabase = createServerClient(
    getSupabaseUrl()!,
    getSupabasePublishableKey()!,
    {
      cookieOptions: supabaseAuthCookieOptions,
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value),
          );
          supabaseResponse = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options: cookieOpts }) =>
            supabaseResponse.cookies.set(name, value, {
              ...cookieOpts,
              ...supabaseAuthCookieOptions,
            }),
          );
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value),
          );
        },
      },
    },
  );

  // createServerClient 와 getClaims 사이에 다른 로직을 넣지 않습니다.
  const { data } = await supabase.auth.getClaims();
  const isSignedIn = Boolean(data?.claims?.sub);

  if (isHubPath && !isSignedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", options?.asHubPath ? "/hub" : pathname);
    return copySessionOnto(NextResponse.redirect(url), supabaseResponse);
  }

  if (isLoginPath && isSignedIn) {
    const url = request.nextUrl.clone();
    url.pathname = "/hub";
    return copySessionOnto(NextResponse.redirect(url), supabaseResponse);
  }

  // auth 콜백·로그아웃 경로는 그대로 통과
  void isAuthPath;

  return supabaseResponse;
}
