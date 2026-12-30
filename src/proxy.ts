import { NextResponse, type NextRequest } from "next/server";
import {
  HUB_HOST,
  isHubHost,
  isHubSurfacePath,
  isSmartAppsHost,
  normalizeHost,
  shouldRedirectHubSurfaceToHubHost,
} from "@/lib/app-host";
import { updateSession } from "@/lib/supabase/proxy";

function requestHost(request: NextRequest): string {
  return normalizeHost(
    request.headers.get("x-forwarded-host") ?? request.headers.get("host"),
  );
}

function redirectToHubHost(request: NextRequest): NextResponse {
  const dest = new URL(
    `${request.nextUrl.pathname}${request.nextUrl.search}`,
    `https://${HUB_HOST}`,
  );
  return NextResponse.redirect(dest, 308);
}

function copySessionHeaders(target: NextResponse, from: NextResponse) {
  from.cookies.getAll().forEach((cookie) => {
    target.cookies.set(cookie.name, cookie.value);
  });
  for (const header of ["cache-control", "expires", "pragma"]) {
    const value = from.headers.get(header);
    if (value) target.headers.set(header, value);
  }
}

/** Next.js 16 Proxy — 호스트별 루트, 허브 이동, /hub·로그인·Auth 세션 게이트 */
export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const host = requestHost(request);
  const appsHost = isSmartAppsHost(host);
  const hubHost = isHubHost(host);

  if (shouldRedirectHubSurfaceToHubHost(host) && isHubSurfacePath(pathname)) {
    return redirectToHubHost(request);
  }

  if (appsHost && pathname === "/") {
    const url = request.nextUrl.clone();
    url.pathname = "/smart";
    return NextResponse.rewrite(url);
  }

  // 공개 랜딩·허브 호스트에서는 /smart를 각 호스트 홈으로 돌립니다.
  if (!appsHost && pathname === "/smart") {
    return NextResponse.redirect(new URL(hubHost ? "/hub" : "/", request.url));
  }

  // 허브 호스트 루트는 멤버 허브입니다. 쿼리(?app=1 등)는 유지합니다.
  if (hubHost && pathname === "/") {
    const sessionResponse = await updateSession(request, { asHubPath: true });
    if (sessionResponse.headers.get("location")) {
      return sessionResponse;
    }
    const url = request.nextUrl.clone();
    url.pathname = "/hub";
    const rewrite = NextResponse.rewrite(url);
    copySessionHeaders(rewrite, sessionResponse);
    return rewrite;
  }

  if (isHubSurfacePath(pathname)) {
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
