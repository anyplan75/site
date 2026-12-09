import { connection } from "next/server";
import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import {
  getSupabaseKeyEnvName,
  isSupabaseConfigured,
} from "@/lib/supabase/env";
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
  /**
   * 역할 읽기 실패 시 원인 요약 (배너용).
   * 비밀값·토큰은 넣지 않습니다.
   */
  roleReadError: string | null;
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
  roleReadError: null,
});

type ProfileFields = {
  role: HubRole | null;
  email: string | null;
  displayName: string | null;
  source: Exclude<HubRoleSource, "fallback-staff" | "none">;
};

/** RPC jsonb 가 객체·JSON 문자열·1행 배열로 와도 읽기 */
function fromRpcPayload(data: unknown): ProfileFields | null {
  let payload: unknown = data;

  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload) as unknown;
    } catch {
      return null;
    }
  }

  if (Array.isArray(payload)) {
    payload = payload[0] ?? null;
  }

  if (!payload || typeof payload !== "object") return null;

  const row = payload as Record<string, unknown>;
  return {
    role: parseRole(row.role),
    email: typeof row.email === "string" ? row.email : null,
    displayName:
      typeof row.display_name === "string" ? row.display_name : null,
    source: "profiles-rpc",
  };
}

function shortError(
  prefix: string,
  error: { message?: string; code?: string } | null | undefined,
): string {
  const code = error?.code ? ` [${error.code}]` : "";
  return `${prefix}${code}: ${error?.message ?? "실패"}`;
}

/**
 * 서버에서 현재 허브 세션·역할을 읽습니다.
 *
 * 역할 우선순위:
 * 1) `profiles` select (Bearer 토큰 명시)
 * 2) RPC `my_hub_profile` (Bearer 토큰 명시)
 * 3) 없으면 role=null → 사원 폴백 + roleReadError
 */
export async function getHubAuthSession(): Promise<HubAuthSession> {
  if (!isSupabaseConfigured()) {
    return emptySession(false);
  }

  await connection();

  const keyEnvName = getSupabaseKeyEnvName();

  try {
    const cookieClient = await createServerSupabaseClient();

    const { data: claimsData, error: claimsError } =
      await cookieClient.auth.getClaims();
    const claimsSub = claimsData?.claims?.sub;
    if (!claimsSub || typeof claimsSub !== "string") {
      return emptySession(true);
    }

    // 쿠키에서 액세스 토큰을 꺼내 PostgREST 에 직접 붙입니다.
    // (SSR 쿠키 클라이언트만 쓰면 JWT 미전달 → auth.uid() null → 0행/RPC null)
    const { data: sessionData, error: sessionError } =
      await cookieClient.auth.getSession();
    const accessToken = sessionData.session?.access_token;

    const notes: string[] = [];
    if (keyEnvName) notes.push(`env키=${keyEnvName}`);
    else notes.push("env키=없음");
    if (claimsError?.message) notes.push(`claims: ${claimsError.message}`);
    if (sessionError?.message) notes.push(`session: ${sessionError.message}`);

    if (!accessToken) {
      return {
        authConfigured: true,
        signedIn: true,
        userId: claimsSub,
        email:
          typeof claimsData.claims?.email === "string"
            ? claimsData.claims.email
            : null,
        displayName: null,
        role: null,
        roleSource: "fallback-staff",
        roleReadError: [
          ...notes,
          "access_token 없음 — 재로그인 필요(쿠키 세션 깨짐)",
        ].join(" · "),
      };
    }

    const supabase = createAuthedSupabaseClient(accessToken);

    const { data: userData, error: userError } =
      await supabase.auth.getUser(accessToken);
    if (userError?.message) notes.push(`getUser: ${userError.message}`);

    const userId = userData.user?.id ?? claimsSub;
    const emailFromAuth =
      (typeof userData.user?.email === "string" && userData.user.email) ||
      (typeof claimsData.claims?.email === "string"
        ? claimsData.claims.email
        : null);

    let profile: ProfileFields | null = null;

    // 1) select 먼저 — RPC 없이도 본인 행이면 admin
    const { data: row, error: profileError } = await supabase
      .from("profiles")
      .select("role, email, display_name")
      .eq("id", userId)
      .maybeSingle();

    if (profileError) {
      notes.push(shortError("profiles.select", profileError));
    } else if (row) {
      profile = {
        role: parseRole(row.role),
        email: typeof row.email === "string" ? row.email : null,
        displayName:
          typeof row.display_name === "string" ? row.display_name : null,
        source: "profiles-select",
      };
    } else {
      notes.push("profiles.select: 0행");
    }

    // 2) RPC (DB에 있어도 JWT 없으면 null)
    if (!profile) {
      const { data: rpcData, error: rpcError } =
        await supabase.rpc("my_hub_profile");

      if (rpcError) {
        notes.push(shortError("my_hub_profile", rpcError));
      } else {
        profile = fromRpcPayload(rpcData);
        if (!profile) {
          notes.push(
            "my_hub_profile: 빈 응답(호출 시 auth.uid null 가능)",
          );
        }
      }
    }

    const role = profile?.role ?? null;

    return {
      authConfigured: true,
      signedIn: true,
      userId,
      email: profile?.email || emailFromAuth,
      displayName: profile?.displayName ?? null,
      role,
      roleSource: role
        ? (profile?.source ?? "profiles-select")
        : "fallback-staff",
      roleReadError: role ? null : notes.join(" · "),
    };
  } catch (err) {
    // connection()/cookies postpone·redirect 등을 삼키면 검은 digest 화면이 납니다.
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return {
      ...emptySession(true),
      roleReadError: `예외: ${message}`,
    };
  }
}
