import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canEditProject } from "@/lib/hub/roles";
import {
  isHubAudienceType,
  isHubShareKind,
  isHubShareStatus,
  type HubAudienceType,
  type HubShareKind,
  type HubShareStatus,
} from "@/lib/hub/visibility-meta";

export type {
  HubAudienceType,
  HubShareKind,
  HubShareStatus,
} from "@/lib/hub/visibility-meta";
export {
  HUB_AUDIENCE_TYPE_LABEL,
  HUB_AUDIENCE_TYPES,
  HUB_SHARE_KIND_LABEL,
  HUB_SHARE_KINDS,
  HUB_SHARE_STATUSES,
} from "@/lib/hub/visibility-meta";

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

export type HubShareAudience = {
  type: HubAudienceType;
  id: string;
  label: string;
};

export type HubShareItem = {
  id: string;
  kind: HubShareKind;
  projectId: string | null;
  title: string;
  body: string;
  whenLabel: string;
  place: string;
  status: HubShareStatus;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  audiences: HubShareAudience[];
};

const SQL_HINT =
  "supabase/visibility.sql 을 Supabase SQL Editor에서 실행했는지 확인해 주세요.";

type AudienceInput = { type: HubAudienceType; id: string };

function parseAudiencesFromForm(
  profileIds: string[],
  projectIds: string[],
): AudienceInput[] {
  const out: AudienceInput[] = [];
  for (const id of profileIds) {
    const trimmed = id.trim();
    if (trimmed) out.push({ type: "profile", id: trimmed });
  }
  for (const id of projectIds) {
    const trimmed = id.trim();
    if (trimmed) out.push({ type: "project", id: trimmed });
  }
  return out;
}

async function loadAudiencesForItems(
  supabase: Awaited<ReturnType<typeof createBearerClient>>,
  itemIds: string[],
): Promise<Map<string, HubShareAudience[]>> {
  const map = new Map<string, HubShareAudience[]>();
  if (itemIds.length === 0) return map;

  const { data, error } = await supabase
    .from("hub_share_audiences")
    .select("item_id, audience_type, audience_id")
    .in("item_id", itemIds);

  if (error || !data) return map;

  const profileIds = new Set<string>();
  const projectIds = new Set<string>();
  for (const row of data) {
    const r = row as {
      item_id: string;
      audience_type: string;
      audience_id: string;
    };
    if (r.audience_type === "profile") profileIds.add(r.audience_id);
    if (r.audience_type === "project") projectIds.add(r.audience_id);
  }

  const profileLabels = new Map<string, string>();
  const projectLabels = new Map<string, string>();

  if (profileIds.size > 0) {
    const { data: profiles } = await supabase
      .from("profiles")
      .select("id, display_name, email")
      .in("id", [...profileIds]);
    for (const p of profiles ?? []) {
      const row = p as {
        id: string;
        display_name: string | null;
        email: string | null;
      };
      profileLabels.set(
        row.id,
        row.display_name || row.email || "이름 없음",
      );
    }
  }

  if (projectIds.size > 0) {
    const { data: projects } = await supabase
      .from("hub_projects")
      .select("id, name")
      .in("id", [...projectIds]);
    for (const p of projects ?? []) {
      const row = p as { id: string; name: string };
      projectLabels.set(row.id, row.name);
    }
  }

  for (const row of data) {
    const r = row as {
      item_id: string;
      audience_type: string;
      audience_id: string;
    };
    if (!isHubAudienceType(r.audience_type)) continue;
    const list = map.get(r.item_id) ?? [];
    list.push({
      type: r.audience_type,
      id: r.audience_id,
      label:
        r.audience_type === "profile"
          ? profileLabels.get(r.audience_id) || "인원"
          : projectLabels.get(r.audience_id) || "프로젝트",
    });
    map.set(r.item_id, list);
  }

  return map;
}

function mapItem(
  row: {
    id: string;
    kind: string;
    project_id: string | null;
    title: string;
    body: string | null;
    when_label: string | null;
    place: string | null;
    status: string;
    created_by: string | null;
    created_at: string;
    updated_at: string;
  },
  audiences: HubShareAudience[],
): HubShareItem | null {
  if (!isHubShareKind(row.kind) || !isHubShareStatus(row.status)) return null;
  return {
    id: row.id,
    kind: row.kind,
    projectId: row.project_id,
    title: row.title,
    body: row.body ?? "",
    whenLabel: row.when_label ?? "",
    place: row.place ?? "",
    status: row.status,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    audiences,
  };
}

/**
 * 로그인 사용자에게 공개된 일정·업무 목록.
 * kind 필터 가능. projectId가 있으면 해당 프로젝트에 묶인 항목만.
 */
export async function listShareItems(options?: {
  kind?: HubShareKind;
  projectId?: string;
}): Promise<{ items: HubShareItem[]; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { items: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { items: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    let query = supabase
      .from("hub_share_items")
      .select(
        "id, kind, project_id, title, body, when_label, place, status, created_by, created_at, updated_at",
      )
      .order("updated_at", { ascending: false });

    if (options?.kind) {
      query = query.eq("kind", options.kind);
    }
    if (options?.projectId) {
      query = query.eq("project_id", options.projectId);
    }

    const { data, error } = await query;

    if (error) {
      return {
        items: [],
        error:
          error.code === "42P01" || error.code === "42501"
            ? `일정·업무를 읽을 수 없습니다. ${SQL_HINT}`
            : `목록을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const rows = (data ?? []) as Array<{
      id: string;
      kind: string;
      project_id: string | null;
      title: string;
      body: string | null;
      when_label: string | null;
      place: string | null;
      status: string;
      created_by: string | null;
      created_at: string;
      updated_at: string;
    }>;

    const audienceMap = await loadAudiencesForItems(
      supabase,
      rows.map((r) => r.id),
    );

    const items = rows
      .map((r) => mapItem(r, audienceMap.get(r.id) ?? []))
      .filter((i): i is HubShareItem => i !== null);

    return { items };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { items: [], error: message };
  }
}

export async function createShareItem(input: {
  kind: HubShareKind;
  title: string;
  body?: string;
  whenLabel?: string;
  place?: string;
  status?: HubShareStatus;
  projectId?: string | null;
  profileIds?: string[];
  projectGroupIds?: string[];
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const title = input.title.trim();
  if (!title) return { ok: false, error: "제목을 입력해 주세요." };
  if (title.length > 200) {
    return { ok: false, error: "제목은 200자 이하로 적어 주세요." };
  }
  if (!isHubShareKind(input.kind)) {
    return { ok: false, error: "일정 또는 업무를 선택해 주세요." };
  }

  const status = input.status ?? "예정";
  if (!isHubShareStatus(status)) {
    return { ok: false, error: "상태 값이 올바르지 않습니다." };
  }

  const audiences = parseAudiencesFromForm(
    input.profileIds ?? [],
    input.projectGroupIds ?? [],
  );
  if (audiences.length === 0) {
    return {
      ok: false,
      error: "공개 대상을 인원 또는 프로젝트 그룹에서 하나 이상 골라 주세요.",
    };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 일정·업무와 공개 범위를 설정할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_share_items")
      .insert({
        kind: input.kind,
        title,
        body: (input.body ?? "").trim(),
        when_label: (input.whenLabel ?? "").trim(),
        place: (input.place ?? "").trim(),
        status,
        project_id: input.projectId || null,
        created_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501" || error.code === "42P01"
            ? `저장이 거부되었습니다. ${SQL_HINT}`
            : `저장 실패: ${error.message}`,
      };
    }

    const itemId = data?.id as string | undefined;
    if (!itemId) {
      return { ok: false, error: "항목이 생성되지 않았습니다." };
    }

    const { error: audError } = await supabase
      .from("hub_share_audiences")
      .insert(
        audiences.map((a) => ({
          item_id: itemId,
          audience_type: a.type,
          audience_id: a.id,
        })),
      );

    if (audError) {
      await supabase.from("hub_share_items").delete().eq("id", itemId);
      return {
        ok: false,
        error: `공개 대상 저장 실패: ${audError.message}`,
      };
    }

    return { ok: true, id: itemId };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function updateShareItemAudiences(input: {
  itemId: string;
  profileIds?: string[];
  projectGroupIds?: string[];
}): Promise<{ ok: boolean; error?: string }> {
  const itemId = input.itemId.trim();
  if (!itemId) return { ok: false, error: "항목을 찾을 수 없습니다." };

  const audiences = parseAudiencesFromForm(
    input.profileIds ?? [],
    input.projectGroupIds ?? [],
  );
  if (audiences.length === 0) {
    return {
      ok: false,
      error: "공개 대상을 하나 이상 남겨 주세요.",
    };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 공개 범위를 바꿀 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error: delError } = await supabase
      .from("hub_share_audiences")
      .delete()
      .eq("item_id", itemId);

    if (delError) {
      return { ok: false, error: `공개 대상 초기화 실패: ${delError.message}` };
    }

    const { error: insError } = await supabase
      .from("hub_share_audiences")
      .insert(
        audiences.map((a) => ({
          item_id: itemId,
          audience_type: a.type,
          audience_id: a.id,
        })),
      );

    if (insError) {
      return { ok: false, error: `공개 대상 저장 실패: ${insError.message}` };
    }

    await supabase
      .from("hub_share_items")
      .update({ updated_at: new Date().toISOString() })
      .eq("id", itemId);

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function deleteShareItem(
  itemId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!itemId.trim()) {
    return { ok: false, error: "항목을 찾을 수 없습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 삭제할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_share_items")
      .delete()
      .eq("id", itemId);

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501"
            ? `삭제가 거부되었습니다. ${SQL_HINT}`
            : `삭제 실패: ${error.message}`,
      };
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
