import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  canCreateProject,
  canEditProject,
  HUB_ROLES,
  type HubRole,
} from "@/lib/hub/roles";
import type { HubMember } from "@/lib/hub/members";
import {
  isHubProjectStatus,
  type HubProjectStatus,
} from "@/lib/hub/project-meta";

export type { HubProjectStatus } from "@/lib/hub/project-meta";
export {
  HUB_PROJECT_STATUSES,
  HUB_PROJECT_STATUS_LABEL,
  isHubProjectStatus,
} from "@/lib/hub/project-meta";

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

export type HubProject = {
  id: string;
  name: string;
  summary: string;
  status: HubProjectStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  memberCount: number;
};

export type HubProjectMember = {
  profileId: string;
  email: string | null;
  displayName: string | null;
  role: HubRole | null;
  assignedAt: string;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function mapProject(
  row: {
    id: string;
    name: string;
    summary: string | null;
    status: string;
    created_by: string | null;
    created_at: string;
    updated_at: string;
  },
  memberCount: number,
): HubProject | null {
  if (!isHubProjectStatus(row.status)) return null;
  return {
    id: row.id,
    name: row.name,
    summary: row.summary ?? "",
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    memberCount,
  };
}

const SQL_HINT =
  "supabase/projects.sql 을 Supabase SQL Editor에서 실행했는지 확인해 주세요.";

/**
 * 로그인 사용자에게 보이는 프로젝트 목록.
 * RLS: 관리자·임원=전체, 그 외=소속만.
 */
export async function listHubProjects(): Promise<{
  projects: HubProject[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { projects: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { projects: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_projects")
      .select(
        "id, name, summary, status, created_by, created_at, updated_at, hub_project_members(count)",
      )
      .order("updated_at", { ascending: false });

    if (error) {
      return {
        projects: [],
        error:
          error.message.includes("does not exist") ||
          error.code === "42P01" ||
          error.code === "42501"
            ? `프로젝트 목록을 읽을 수 없습니다. ${SQL_HINT}`
            : `프로젝트 목록을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const projects = (data ?? [])
      .map((row) => {
        const r = row as {
          id: string;
          name: string;
          summary: string | null;
          status: string;
          created_by: string | null;
          created_at: string;
          updated_at: string;
          hub_project_members?: { count: number }[] | null;
        };
        const count = Array.isArray(r.hub_project_members)
          ? Number(r.hub_project_members[0]?.count ?? 0)
          : 0;
        return mapProject(r, count);
      })
      .filter((p): p is HubProject => p !== null);

    return { projects };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { projects: [], error: message };
  }
}

/**
 * 프로젝트 한 건 + 소속 멤버.
 */
export async function getHubProject(projectId: string): Promise<{
  project: HubProject | null;
  members: HubProjectMember[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return {
      project: null,
      members: [],
      error: "Auth가 설정되지 않았습니다.",
    };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { project: null, members: [], error: "로그인이 필요합니다." };
  }

  if (!projectId) {
    return { project: null, members: [], error: "프로젝트를 찾을 수 없습니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data: projectRow, error: projectError } = await supabase
      .from("hub_projects")
      .select("id, name, summary, status, created_by, created_at, updated_at")
      .eq("id", projectId)
      .maybeSingle();

    if (projectError) {
      return {
        project: null,
        members: [],
        error:
          projectError.code === "42501" || projectError.code === "42P01"
            ? `프로젝트를 읽을 수 없습니다. ${SQL_HINT}`
            : `프로젝트를 불러오지 못했습니다: ${projectError.message}`,
      };
    }

    if (!projectRow) {
      return {
        project: null,
        members: [],
        error: "프로젝트가 없거나 볼 권한이 없습니다.",
      };
    }

    // profile_id·assigned_by 둘 다 profiles FK라 embed 시 관계를 명시해야 함
    const { data: memberRows, error: memberError } = await supabase
      .from("hub_project_members")
      .select(
        "profile_id, assigned_at, profiles!hub_project_members_profile_id_fkey(id, email, display_name, role)",
      )
      .eq("project_id", projectId)
      .order("assigned_at", { ascending: true });

    if (memberError) {
      return {
        project: mapProject(
          projectRow as {
            id: string;
            name: string;
            summary: string | null;
            status: string;
            created_by: string | null;
            created_at: string;
            updated_at: string;
          },
          0,
        ),
        members: [],
        error: `멤버 목록을 불러오지 못했습니다: ${memberError.message}`,
      };
    }

    const members: HubProjectMember[] = (memberRows ?? []).map((row) => {
      const r = row as {
        profile_id: string;
        assigned_at: string;
        profiles:
          | {
              id: string;
              email: string | null;
              display_name: string | null;
              role: string;
            }
          | {
              id: string;
              email: string | null;
              display_name: string | null;
              role: string;
            }[]
          | null;
      };
      const profile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      const roleRaw = profile?.role;
      return {
        profileId: r.profile_id,
        email: profile?.email ?? null,
        displayName: profile?.display_name ?? null,
        role: roleRaw && isHubRole(roleRaw) ? roleRaw : null,
        assignedAt: r.assigned_at,
      };
    });

    const project = mapProject(
      projectRow as {
        id: string;
        name: string;
        summary: string | null;
        status: string;
        created_by: string | null;
        created_at: string;
        updated_at: string;
      },
      members.length,
    );

    return { project, members };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { project: null, members: [], error: message };
  }
}

/** 멤버 배정용 전체 프로필 (관리자·임원) */
export async function listAssignableMembers(): Promise<{
  members: HubMember[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { members: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (
    !session.signedIn ||
    !session.role ||
    !canEditProject(session.role)
  ) {
    return {
      members: [],
      error: "관리자·임원만 멤버를 배정할 수 있습니다.",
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
          error.code === "42501"
            ? `멤버 목록을 읽을 수 없습니다. ${SQL_HINT}`
            : `멤버 목록을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const members = (data ?? [])
      .map((row) => {
        const r = row as {
          id: string;
          email: string | null;
          display_name: string | null;
          role: string;
          updated_at: string | null;
        };
        if (!isHubRole(r.role)) return null;
        return {
          id: r.id,
          email: r.email,
          displayName: r.display_name,
          role: r.role,
          updatedAt: r.updated_at,
        } satisfies HubMember;
      })
      .filter((m): m is HubMember => m !== null);

    return { members };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { members: [], error: message };
  }
}

export async function createHubProject(input: {
  name: string;
  summary?: string;
  status?: HubProjectStatus;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const name = input.name.trim();
  if (!name) {
    return { ok: false, error: "프로젝트 이름을 입력해 주세요." };
  }
  if (name.length > 120) {
    return { ok: false, error: "이름은 120자 이하로 적어 주세요." };
  }

  const summary = (input.summary ?? "").trim();
  if (summary.length > 2000) {
    return { ok: false, error: "요약은 2000자 이하로 적어 주세요." };
  }

  const status = input.status ?? "active";
  if (!isHubProjectStatus(status)) {
    return { ok: false, error: "상태 값이 올바르지 않습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canCreateProject(session.role)) {
    return { ok: false, error: "관리자만 프로젝트를 만들 수 있습니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_projects")
      .insert({
        name,
        summary,
        status,
        created_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501" || error.code === "42P01"
            ? `프로젝트 생성이 거부되었습니다. ${SQL_HINT}`
            : `프로젝트 생성 실패: ${error.message}`,
      };
    }

    if (!data?.id) {
      return { ok: false, error: "프로젝트가 생성되지 않았습니다." };
    }

    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function updateHubProject(input: {
  projectId: string;
  name: string;
  summary?: string;
  status?: HubProjectStatus;
}): Promise<{ ok: boolean; error?: string }> {
  const projectId = input.projectId.trim();
  const name = input.name.trim();
  if (!projectId) {
    return { ok: false, error: "프로젝트를 찾을 수 없습니다." };
  }
  if (!name) {
    return { ok: false, error: "프로젝트 이름을 입력해 주세요." };
  }
  if (name.length > 120) {
    return { ok: false, error: "이름은 120자 이하로 적어 주세요." };
  }

  const summary = (input.summary ?? "").trim();
  if (summary.length > 2000) {
    return { ok: false, error: "요약은 2000자 이하로 적어 주세요." };
  }

  const status = input.status ?? "active";
  if (!isHubProjectStatus(status)) {
    return { ok: false, error: "상태 값이 올바르지 않습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 프로젝트를 수정할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_projects")
      .update({ name, summary, status })
      .eq("id", projectId)
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501"
            ? `프로젝트 수정이 거부되었습니다. ${SQL_HINT}`
            : `프로젝트 수정 실패: ${error.message}`,
      };
    }

    if (!data) {
      return {
        ok: false,
        error: "프로젝트를 찾지 못했거나 수정 권한이 없습니다.",
      };
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function addProjectMember(
  projectId: string,
  profileId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!projectId || !profileId) {
    return { ok: false, error: "프로젝트와 멤버를 선택해 주세요." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 멤버를 배정할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase.from("hub_project_members").insert({
      project_id: projectId,
      profile_id: profileId,
      assigned_by: session.userId,
    });

    if (error) {
      if (error.code === "23505") {
        return { ok: false, error: "이미 이 프로젝트에 소속된 멤버입니다." };
      }
      return {
        ok: false,
        error:
          error.code === "42501"
            ? `멤버 배정이 거부되었습니다. ${SQL_HINT}`
            : `멤버 배정 실패: ${error.message}`,
      };
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function removeProjectMember(
  projectId: string,
  profileId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!projectId || !profileId) {
    return { ok: false, error: "프로젝트와 멤버를 선택해 주세요." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 멤버를 제거할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_project_members")
      .delete()
      .eq("project_id", projectId)
      .eq("profile_id", profileId);

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501"
            ? `멤버 제거가 거부되었습니다. ${SQL_HINT}`
            : `멤버 제거 실패: ${error.message}`,
      };
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
