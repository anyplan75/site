import { connection } from "next/server";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import {
  HUB_ROLES,
  type HubRole,
  type HubRoleSource,
} from "@/lib/hub/roles";

export type { HubRoleSource };

export type HubAuthSession = {
  /** Auth 환경 변수가 채워져 있는지 */
  authConfigured: boolean;
  /** 로그인된 사용자인지 */
  signedIn: boolean;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  /** DB profiles.role — 없으면 null (UI는 기본 사원, roleSource 참고) */
  role: HubRole | null;
  /** 역할이 어디서 왔는지 — mock/staff 폴백 감지용 */
  roleSource: HubRoleSource;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function parseRole(value: unknown): HubRole | null {
  return typeof value === "string" && isHubRole(value) ? value : null;
}

const emptySession = (authConfigured: boolean): HubAuthSession => ({
  authConfigured,
  signedIn: false,
  userId: null,
  email: null,
  displayName: null,
  role: null,
  roleSource: "none",
});

type ProfileFields = {
  role: HubRole | null;
  email: string | null;
  displayName: string | null;
  source: Exclude<HubRoleSource, "fallback-staff" | "none">;
};

function fromRpcPayload(data: unknown): ProfileFields | null {
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const row = data as Record<string, unknown>;
  return {
    role: parseRole(row.role),
    email: typeof row.email === "string" ? row.email : null,
    displayName:
      typeof row.display_name === "string" ? row.display_name : null,
    source: "profiles-rpc",
  };
}

/**
 * 서버에서 현재 허브 세션·역할을 읽습니다.
 * Auth 미설정이면 mock 모드용 빈 세션을 반환합니다.
 *
 * 역할 우선순위:
 * 1) RPC `my_hub_profile` (본인 행 보장 + RLS 우회)
 * 2) `profiles` 직접 select
 * 3) 없으면 role=null → UI는 사원 폴백 (roleSource=fallback-staff)
 *
 * JWT claim 의 role 은 쓰지 않습니다. 쿠키의 localStorage mock 도 로그인 후에는 쓰지 않습니다.
 */
export async function getHubAuthSession(): Promise<HubAuthSession> {
  if (!isSupabaseConfigured()) {
    return emptySession(false);
  }

  // 쿠키·세션에 의존 — 정적 캐시에 안 묶이게 함
  await connection();

  try {
    const supabase = await createServerSupabaseClient();
    const { data: claimsData } = await supabase.auth.getClaims();
    const userId = claimsData?.claims?.sub;
    if (!userId || typeof userId !== "string") {
      return emptySession(true);
    }

    const emailClaim = claimsData?.claims?.email;
    const emailFromClaim =
      typeof emailClaim === "string" ? emailClaim : null;

    let profile: ProfileFields | null = null;

    const { data: rpcData, error: rpcError } =
      await supabase.rpc("my_hub_profile");

    if (!rpcError) {
      profile = fromRpcPayload(rpcData);
    }

    if (!profile) {
      const { data: row, error: profileError } = await supabase
        .from("profiles")
        .select("role, email, display_name")
        .eq("id", userId)
        .maybeSingle();

      if (!profileError && row) {
        profile = {
          role: parseRole(row.role),
          email: typeof row.email === "string" ? row.email : null,
          displayName:
            typeof row.display_name === "string" ? row.display_name : null,
          source: "profiles-select",
        };
      }
    }

    const role = profile?.role ?? null;

    return {
      authConfigured: true,
      signedIn: true,
      userId,
      email: profile?.email || emailFromClaim,
      displayName: profile?.displayName ?? null,
      role,
      roleSource: role ? (profile?.source ?? "profiles-select") : "fallback-staff",
    };
  } catch {
    // 예외 시에도 Auth 설정됨만 표시 — mock 로 떨어지지 않게 layout 에서 로그인으로 보냄
    return emptySession(true);
  }
}
