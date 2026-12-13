import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

/** 쿠키 세션에서 액세스 토큰을 꺼내 Bearer 클라이언트를 만듭니다. */
async function createBearerClient() {
  const cookieClient = await createServerSupabaseClient();
  const { data, error } = await cookieClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error(
      error?.message ||
        "로그인 세션 토큰이 없습니다. 다시 로그인해 주세요.",
    );
  }
  return createAuthedSupabaseClient(token);
}

export type HubMember = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: HubRole;
  updatedAt: string | null;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function mapRow(row: {
  id: string;
  email: string | null;
  display_name: string | null;
  role: string;
  updated_at: string | null;
}): HubMember | null {
  if (!isHubRole(row.role)) return null;
  return {
    id: row.id,
    email: row.email,
    displayName: row.display_name,
    role: row.role,
    updatedAt: row.updated_at,
  };
}

/**
 * 멤버 목록을 읽습니다.
 * RLS: profiles_select_admin / profiles_select_executive
 * — 기본은 관리자, allowExecutive 시 임원도 가능(권한 UI용).
 */
export async function listHubMembers(options?: {
  allowExecutive?: boolean;
}): Promise<{
  members: HubMember[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { members: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  const isAdmin = session.role === "admin";
  const isExec = session.role === "executive";
  if (
    !session.signedIn ||
    !(isAdmin || (options?.allowExecutive && isExec))
  ) {
    return {
      members: [],
      error: options?.allowExecutive
        ? "관리자·임원만 멤버 목록을 볼 수 있습니다."
        : "관리자만 멤버 목록을 볼 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("profiles")
      .select("id, email, display_name, role, updated_at")
      .order("display_name", { ascending: true, nullsFirst: false });

    if (error) {
      return {
        members: [],
        error:
          error.message.includes("policy") || error.code === "42501"
            ? "멤버 목록을 읽을 수 없습니다. npm run db:push 로 허브 RLS 마이그레이션을 적용했는지 확인해 주세요."
            : `멤버 목록을 불러오지 못했습니다: ${error.message}`,
      };
    }

    if (!Array.isArray(data)) {
      return {
        members: [],
        error: "멤버 목록 응답 형식이 올바르지 않습니다.",
      };
    }

    const members = data
      .map((row) =>
        mapRow(
          row as {
            id: string;
            email: string | null;
            display_name: string | null;
            role: string;
            updated_at: string | null;
          },
        ),
      )
      .filter((m): m is HubMember => m !== null);

    return { members };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { members: [], error: message };
  }
}

/**
 * 관리자 세션으로 다른 멤버(또는 본인) 역할을 변경합니다.
 * RLS: profiles_update_admin + protect_profile_role 트리거.
 */
export async function updateMemberRole(
  memberId: string,
  nextRole: HubRole,
): Promise<{ ok: boolean; error?: string }> {
  if (!isHubRole(nextRole)) {
    return { ok: false, error: "알 수 없는 역할입니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 역할을 변경할 수 있습니다." };
  }

  if (!memberId) {
    return { ok: false, error: "멤버를 찾을 수 없습니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({ role: nextRole })
      .eq("id", memberId)
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.message.includes("정책") ||
          error.message.includes("관리자") ||
          error.code === "42501"
            ? "역할 변경이 거부되었습니다. supabase/admin-rls.sql 실행과 본인 관리자 역할을 확인해 주세요."
            : `역할 변경 실패: ${error.message}`,
      };
    }

    if (!data) {
      return {
        ok: false,
        error:
          "역할이 반영되지 않았습니다. RLS 정책(admin-rls.sql)이 적용됐는지 확인해 주세요.",
      };
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
