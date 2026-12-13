/**
 * 허브 탭 단위 보기/수정 권한.
 * DB `hub_tab_permissions` 덮어쓰기 + 역할 기본값.
 */

import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  HUB_ROLE_SECTIONS,
  HUB_ROLES,
  type HubRole,
  type HubSection,
} from "@/lib/hub/roles";

/** 권한 매트릭스에 나오는 탭 (홈 포함) */
export const HUB_TAB_KEYS = [
  "home",
  "notices",
  "docs",
  "schedule",
  "projects",
  "messages",
  "assistant",
  "bidding",
  "onbid",
  "estimates",
  "admin",
  "permissions",
] as const;

export type HubTabKey = (typeof HUB_TAB_KEYS)[number];

export const HUB_TAB_LABEL: Record<HubTabKey, string> = {
  home: "홈",
  notices: "공지",
  docs: "문서",
  schedule: "일정",
  projects: "프로젝트",
  messages: "메시지",
  assistant: "AI 에이전트",
  bidding: "입찰",
  onbid: "온비드",
  estimates: "견적",
  admin: "관리",
  permissions: "권한",
};

export type HubTabAccess = {
  canView: boolean;
  canEdit: boolean;
  isOverride: boolean;
};

export type HubTabPermissionMap = Record<HubTabKey, HubTabAccess>;

export type HubMemberTabPermissionRow = {
  profileId: string;
  tab: HubTabKey;
  canView: boolean;
  canEdit: boolean;
};

function isHubTabKey(value: string): value is HubTabKey {
  return (HUB_TAB_KEYS as readonly string[]).includes(value);
}

/** 역할 기본 — 보기 (HUB_ROLE_SECTIONS + estimates/permissions) */
export function defaultTabCanView(role: HubRole, tab: HubTabKey): boolean {
  if (tab === "home") return true;
  if (tab === "estimates") {
    return HUB_ROLE_SECTIONS[role].includes("docs");
  }
  if (tab === "permissions") {
    return role === "admin" || role === "executive";
  }
  return HUB_ROLE_SECTIONS[role].includes(tab as HubSection);
}

/** 역할 기본 — 수정 */
export function defaultTabCanEdit(role: HubRole, tab: HubTabKey): boolean {
  if (role === "admin") {
    return (
      tab !== "home" &&
      (HUB_TAB_KEYS as readonly string[]).includes(tab)
    );
  }
  if (role === "executive") {
    return tab === "schedule" || tab === "projects" || tab === "permissions";
  }
  return false;
}

export function buildDefaultTabPermissionMap(
  role: HubRole,
): HubTabPermissionMap {
  const map = {} as HubTabPermissionMap;
  for (const tab of HUB_TAB_KEYS) {
    map[tab] = {
      canView: defaultTabCanView(role, tab),
      canEdit: defaultTabCanEdit(role, tab),
      isOverride: false,
    };
  }
  return map;
}

/** 네비에 쓸 보기 가능 섹션 목록 */
export function viewableSectionsFromMap(
  map: HubTabPermissionMap,
): HubSection[] {
  const sections: HubSection[] = [];
  for (const tab of HUB_TAB_KEYS) {
    if (!map[tab].canView) continue;
    if (tab === "estimates") continue;
    sections.push(tab as HubSection);
  }
  return sections;
}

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

function parseRpcMap(
  raw: unknown,
  role: HubRole,
): HubTabPermissionMap {
  const base = buildDefaultTabPermissionMap(role);
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return base;
  }
  const obj = raw as Record<string, unknown>;
  for (const tab of HUB_TAB_KEYS) {
    const entry = obj[tab];
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) continue;
    const row = entry as Record<string, unknown>;
    base[tab] = {
      canView: Boolean(row.can_view),
      canEdit: Boolean(row.can_edit),
      isOverride: Boolean(row.is_override),
    };
  }
  return base;
}

/**
 * 현재 로그인 사용자의 탭 권한.
 * Auth 없거나 mock이면 역할 기본값.
 */
export async function getMyHubTabPermissions(
  roleHint?: HubRole | null,
): Promise<{ map: HubTabPermissionMap; error?: string }> {
  const role = roleHint && HUB_ROLES.includes(roleHint) ? roleHint : "staff";

  if (!isSupabaseConfigured()) {
    return { map: buildDefaultTabPermissionMap(role) };
  }

  try {
    const session = await getHubAuthSession();
    const effectiveRole = session.role ?? role;

    if (!session.signedIn) {
      return { map: buildDefaultTabPermissionMap(effectiveRole) };
    }

    const supabase = await createBearerClient();
    const { data, error } = await supabase.rpc("my_hub_tab_permissions");

    if (error) {
      // 마이그레이션 전 폴백
      if (
        error.message.includes("my_hub_tab_permissions") ||
        error.code === "PGRST202" ||
        error.code === "42883"
      ) {
        return { map: buildDefaultTabPermissionMap(effectiveRole) };
      }
      return {
        map: buildDefaultTabPermissionMap(effectiveRole),
        error: `탭 권한을 읽지 못했습니다: ${error.message}`,
      };
    }

    return { map: parseRpcMap(data, effectiveRole) };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return {
      map: buildDefaultTabPermissionMap(role),
      error: `탭 권한 조회 실패: ${message}`,
    };
  }
}

export async function listHubTabPermissionOverrides(): Promise<{
  rows: HubMemberTabPermissionRow[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { rows: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (
    !session.signedIn ||
    (session.role !== "admin" && session.role !== "executive")
  ) {
    return {
      rows: [],
      error: "관리자·임원만 탭 권한을 볼 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_tab_permissions")
      .select("profile_id, tab, can_view, can_edit");

    if (error) {
      return {
        rows: [],
        error:
          error.message.includes("policy") || error.code === "42501"
            ? "탭 권한을 읽을 수 없습니다. npm run db:push 적용 여부를 확인해 주세요."
            : `탭 권한을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const rows: HubMemberTabPermissionRow[] = [];
    for (const raw of data ?? []) {
      const row = raw as {
        profile_id: string;
        tab: string;
        can_view: boolean;
        can_edit: boolean;
      };
      if (!isHubTabKey(row.tab)) continue;
      rows.push({
        profileId: row.profile_id,
        tab: row.tab,
        canView: row.can_view,
        canEdit: row.can_edit,
      });
    }
    return { rows };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { rows: [], error: message };
  }
}

/**
 * 구성원 한 명의 탭 권한을 저장합니다.
 * 역할 기본과 같으면 행을 지워 기본값으로 되돌립니다.
 */
export async function saveMemberTabPermissions(
  profileId: string,
  memberRole: HubRole,
  entries: { tab: HubTabKey; canView: boolean; canEdit: boolean }[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (
    !session.signedIn ||
    (session.role !== "admin" && session.role !== "executive")
  ) {
    return { ok: false, error: "관리자·임원만 탭 권한을 바꿀 수 있습니다." };
  }

  if (!profileId) {
    return { ok: false, error: "멤버 ID가 없습니다." };
  }

  try {
    const supabase = await createBearerClient();
    const toUpsert: {
      profile_id: string;
      tab: HubTabKey;
      can_view: boolean;
      can_edit: boolean;
      updated_by: string | null;
    }[] = [];
    const toDelete: HubTabKey[] = [];

    for (const entry of entries) {
      if (!isHubTabKey(entry.tab)) continue;
      const canView = entry.canView;
      const canEdit = entry.canEdit && canView;
      const defView = defaultTabCanView(memberRole, entry.tab);
      const defEdit = defaultTabCanEdit(memberRole, entry.tab);

      if (canView === defView && canEdit === defEdit) {
        toDelete.push(entry.tab);
      } else {
        toUpsert.push({
          profile_id: profileId,
          tab: entry.tab,
          can_view: canView,
          can_edit: canEdit,
          updated_by: session.userId,
        });
      }
    }

    if (toDelete.length > 0) {
      const { error: delError } = await supabase
        .from("hub_tab_permissions")
        .delete()
        .eq("profile_id", profileId)
        .in("tab", toDelete);
      if (delError) {
        return { ok: false, error: `기본값 복원 실패: ${delError.message}` };
      }
    }

    if (toUpsert.length > 0) {
      const { error: upError } = await supabase
        .from("hub_tab_permissions")
        .upsert(toUpsert, { onConflict: "profile_id,tab" });
      if (upError) {
        return { ok: false, error: `저장 실패: ${upError.message}` };
      }
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

/** 서버 페이지/액션용 — 보기 권한 없으면 메시지 */
export function tabViewDeniedMessage(tab: HubTabKey): string {
  return `「${HUB_TAB_LABEL[tab]}」 탭 보기 권한이 없습니다.`;
}

export function tabEditDeniedMessage(tab: HubTabKey): string {
  return `「${HUB_TAB_LABEL[tab]}」 탭 수정 권한이 없습니다.`;
}

export function resolveTabAccess(
  map: HubTabPermissionMap,
  tab: HubTabKey,
): HubTabAccess {
  return map[tab] ?? { canView: false, canEdit: false, isOverride: false };
}
