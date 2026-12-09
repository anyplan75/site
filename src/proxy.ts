import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

/** Next.js 16 Proxy — /hub·로그인·Auth 경로에서 세션 갱신·게이트 */
export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ["/hub", "/hub/:path*", "/login", "/login/:path*", "/auth/:path*"],
};
