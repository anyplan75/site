import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { canEditProject } from "@/lib/hub/roles";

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

export type HubProjectRoom = {
  id: string;
  projectId: string;
  title: string;
  summary: string;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  noteCount: number;
};

export type HubRoomNote = {
  id: string;
  roomId: string;
  body: string;
  isDecision: boolean;
  createdBy: string | null;
  authorName: string | null;
  createdAt: string;
  updatedAt: string;
  canEdit: boolean;
};

const SQL_HINT =
  "supabase/rooms.sql 을 Supabase SQL Editor에서 실행했는지 확인해 주세요. (projects.sql 선행)";

/**
 * 프로젝트 회의실 목록.
 * RLS: 관리자·임원 또는 프로젝트 소속.
 */
export async function listProjectRooms(projectId: string): Promise<{
  rooms: HubProjectRoom[];
  error?: string;
}> {
  if (!projectId) {
    return { rooms: [], error: "프로젝트를 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { rooms: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { rooms: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_project_rooms")
      .select(
        "id, project_id, title, summary, created_by, created_at, updated_at, hub_room_notes(count)",
      )
      .eq("project_id", projectId)
      .order("updated_at", { ascending: false });

    if (error) {
      return {
        rooms: [],
        error:
          error.code === "42P01" || error.code === "42501"
            ? `회의실을 읽을 수 없습니다. ${SQL_HINT}`
            : `회의실 목록을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const rooms = (data ?? []).map((row) => {
      const r = row as {
        id: string;
        project_id: string;
        title: string;
        summary: string | null;
        created_by: string | null;
        created_at: string;
        updated_at: string;
        hub_room_notes?: { count: number }[] | null;
      };
      const count = Array.isArray(r.hub_room_notes)
        ? Number(r.hub_room_notes[0]?.count ?? 0)
        : 0;
      return {
        id: r.id,
        projectId: r.project_id,
        title: r.title,
        summary: r.summary ?? "",
        createdBy: r.created_by,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        noteCount: count,
      } satisfies HubProjectRoom;
    });

    return { rooms };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { rooms: [], error: message };
  }
}

export async function getProjectRoom(roomId: string): Promise<{
  room: HubProjectRoom | null;
  notes: HubRoomNote[];
  error?: string;
}> {
  if (!roomId) {
    return { room: null, notes: [], error: "회의실을 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return {
      room: null,
      notes: [],
      error: "Auth가 설정되지 않았습니다.",
    };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { room: null, notes: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data: roomRow, error: roomError } = await supabase
      .from("hub_project_rooms")
      .select("id, project_id, title, summary, created_by, created_at, updated_at")
      .eq("id", roomId)
      .maybeSingle();

    if (roomError) {
      return {
        room: null,
        notes: [],
        error:
          roomError.code === "42P01" || roomError.code === "42501"
            ? `회의실을 읽을 수 없습니다. ${SQL_HINT}`
            : `회의실을 불러오지 못했습니다: ${roomError.message}`,
      };
    }

    if (!roomRow) {
      return {
        room: null,
        notes: [],
        error: "회의실이 없거나 볼 권한이 없습니다.",
      };
    }

    const { data: noteRows, error: noteError } = await supabase
      .from("hub_room_notes")
      .select(
        "id, room_id, body, is_decision, created_by, created_at, updated_at, profiles(display_name, email)",
      )
      .eq("room_id", roomId)
      .order("created_at", { ascending: true });

    if (noteError) {
      return {
        room: {
          id: (roomRow as { id: string }).id,
          projectId: (roomRow as { project_id: string }).project_id,
          title: (roomRow as { title: string }).title,
          summary: ((roomRow as { summary: string | null }).summary) ?? "",
          createdBy: (roomRow as { created_by: string | null }).created_by,
          createdAt: (roomRow as { created_at: string }).created_at,
          updatedAt: (roomRow as { updated_at: string }).updated_at,
          noteCount: 0,
        },
        notes: [],
        error: `기록을 불러오지 못했습니다: ${noteError.message}`,
      };
    }

    const isManager =
      session.role != null && canEditProject(session.role);

    const notes: HubRoomNote[] = (noteRows ?? []).map((row) => {
      const r = row as {
        id: string;
        room_id: string;
        body: string;
        is_decision: boolean;
        created_by: string | null;
        created_at: string;
        updated_at: string;
        profiles:
          | { display_name: string | null; email: string | null }
          | { display_name: string | null; email: string | null }[]
          | null;
      };
      const profile = Array.isArray(r.profiles) ? r.profiles[0] : r.profiles;
      return {
        id: r.id,
        roomId: r.room_id,
        body: r.body,
        isDecision: Boolean(r.is_decision),
        createdBy: r.created_by,
        authorName: profile?.display_name || profile?.email || null,
        createdAt: r.created_at,
        updatedAt: r.updated_at,
        canEdit:
          isManager ||
          (r.created_by != null && r.created_by === session.userId),
      };
    });

    const rr = roomRow as {
      id: string;
      project_id: string;
      title: string;
      summary: string | null;
      created_by: string | null;
      created_at: string;
      updated_at: string;
    };

    return {
      room: {
        id: rr.id,
        projectId: rr.project_id,
        title: rr.title,
        summary: rr.summary ?? "",
        createdBy: rr.created_by,
        createdAt: rr.created_at,
        updatedAt: rr.updated_at,
        noteCount: notes.length,
      },
      notes,
    };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { room: null, notes: [], error: message };
  }
}

export async function createProjectRoom(input: {
  projectId: string;
  title: string;
  summary?: string;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const projectId = input.projectId.trim();
  const title = input.title.trim();
  if (!projectId) return { ok: false, error: "프로젝트를 찾을 수 없습니다." };
  if (!title) return { ok: false, error: "방 이름을 입력해 주세요." };
  if (title.length > 120) {
    return { ok: false, error: "방 이름은 120자 이하로 적어 주세요." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_project_rooms")
      .insert({
        project_id: projectId,
        title,
        summary: (input.summary ?? "").trim(),
        created_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501" || error.code === "42P01"
            ? `회의실 생성이 거부되었습니다. ${SQL_HINT}`
            : `회의실 생성 실패: ${error.message}`,
      };
    }

    if (!data?.id) {
      return { ok: false, error: "회의실이 생성되지 않았습니다." };
    }

    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function addRoomNote(input: {
  roomId: string;
  body: string;
  isDecision?: boolean;
}): Promise<{ ok: boolean; id?: string; error?: string }> {
  const roomId = input.roomId.trim();
  const body = input.body.trim();
  if (!roomId) return { ok: false, error: "회의실을 찾을 수 없습니다." };
  if (!body) return { ok: false, error: "내용을 입력해 주세요." };
  if (body.length > 8000) {
    return { ok: false, error: "내용은 8000자 이하로 적어 주세요." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_room_notes")
      .insert({
        room_id: roomId,
        body,
        is_decision: Boolean(input.isDecision),
        created_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501" || error.code === "42P01"
            ? `기록 작성이 거부되었습니다. ${SQL_HINT}`
            : `기록 작성 실패: ${error.message}`,
      };
    }

    if (!data?.id) {
      return { ok: false, error: "기록이 저장되지 않았습니다." };
    }

    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

export async function deleteRoomNote(
  noteId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!noteId.trim()) {
    return { ok: false, error: "기록을 찾을 수 없습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_room_notes")
      .delete()
      .eq("id", noteId);

    if (error) {
      return {
        ok: false,
        error:
          error.code === "42501"
            ? `삭제가 거부되었습니다. 본인 기록 또는 관리자·임원만 지울 수 있습니다.`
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

export async function deleteProjectRoom(
  roomId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!roomId.trim()) {
    return { ok: false, error: "회의실을 찾을 수 없습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.role || !canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 회의실을 삭제할 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_project_rooms")
      .delete()
      .eq("id", roomId);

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
