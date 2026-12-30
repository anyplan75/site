import { NextResponse, type NextRequest } from "next/server";
import { isSmartAppsHost, normalizeHost } from "@/lib/app-host";
import { updateSession } from "@/lib/supabase/proxy";

function requestHost(request: NextRequest): string {
  return normalizeHost(
    request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
  );
}

function isHubAuthPath(pathname: string): boolean {
  return (
    pathname === "/hub" ||
    pathname.startsWith("/hub/") ||
    pathname === "/login" ||
    pathname.startsWith("/login/") ||
    pathname.startsWith("/auth/")
  );
}

/** Next.js 16 Proxy — 앱 호스트 루트는 Smart 소개, /hub·로그인·Auth는 세션 게이트 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const appsHost = isSmartAppsHost(requestHost(request));

  if (appsHost && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/smart";
    return NextResponse.rewrite(url);
  }

  // 공개 랜딩 호스트에서는 /smart를 홈으로 돌립니다.
  if (!appsHost && pathname === "/smart") {
    return NextResponse.redirect(new URL("/", request.url));
  }

  if (isHubAuthPath(pathname)) {
    return updateSession(request);
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/smart",
    "/hub",
    "/hub/:path*",
    "/login",
    "/login/:path*",
    "/auth/:path*",
  ],
};
