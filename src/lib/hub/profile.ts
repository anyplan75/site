import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

export type HubAuthSession = {
  /** Auth 환경 변수가 채워져 있는지 */
  authConfigured: boolean;
  /** 로그인된 사용자인지 */
  signedIn: boolean;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  /** DB profiles.role — 없으면 null (UI는 기본 사원) */
  role: HubRole | null;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

const emptySession = (authConfigured: boolean): HubAuthSession => ({
  authConfigured,
  signedIn: false,
  userId: null,
  email: null,
  displayName: null,
  role: null,
});

/**
 * 서버에서 현재 허브 세션·역할을 읽습니다.
 * Auth 미설정이면 mock 모드용 빈 세션을 반환합니다.
 */
export async function getHubAuthSession(): Promise<HubAuthSession> {
  if (!isSupabaseConfigured()) {
    return emptySession(false);
  }

  try {
    const supabase = await createServerSupabaseClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    const userId = claimsData?.claims?.sub;
    if (!userId || typeof userId !== "string") {
      return emptySession(true);
    }

    const emailClaim = claimsData?.claims?.email;
    const email = typeof emailClaim === "string" ? emailClaim : null;

    const { data: profile, error: profileError } = await supabase
      .from("profiles")
      .select("role, email, display_name")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      // profiles 테이블 미생성 등 — 로그인은 유지, 역할은 기본 사원
      return {
        authConfigured: true,
        signedIn: true,
        userId,
        email,
        displayName: null,
        role: null,
      };
    }

    const roleRaw = profile?.role;
    const role =
      typeof roleRaw === "string" && isHubRole(roleRaw) ? roleRaw : null;

    return {
      authConfigured: true,
      signedIn: true,
      userId,
      email:
        (typeof profile?.email === "string" && profile.email) || email || null,
      displayName:
        typeof profile?.display_name === "string" ? profile.display_name : null,
      role,
    };
  } catch {
    return emptySession(true);
  }
}
