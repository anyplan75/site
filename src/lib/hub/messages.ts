import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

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

const SQL_HINT =
  "메시지 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요.";

export type HubMessageKind = "dm" | "group";

export type HubDirectoryPerson = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: HubRole;
};

export type HubChannelSummary = {
  id: string;
  kind: HubMessageKind;
  title: string;
  updatedAt: string;
  preview: string | null;
  peerLabel: string;
  memberCount: number;
  /** 내가 안 읽은 메시지 수 (본인 작성 제외) */
  unreadCount: number;
};

export type HubChannelMessage = {
  id: string;
  channelId: string;
  body: string;
  createdBy: string | null;
  authorName: string | null;
  createdAt: string;
  canEdit: boolean;
};

export type HubChannelDetail = {
  id: string;
  kind: HubMessageKind;
  title: string;
  peerLabel: string;
  members: { id: string; label: string }[];
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function displayOf(
  displayName: string | null | undefined,
  email: string | null | undefined,
  fallback = "멤버",
) {
  return (displayName && displayName.trim()) || email || fallback;
}

/**
 * 대화 상대 디렉터리 (본인 제외).
 * RLS 대신 hub_message_directory RPC.
 */
export async function listMessageDirectory(): Promise<{
  people: HubDirectoryPerson[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { people: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { people: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase.rpc("hub_message_directory");

    if (error) {
      return {
        people: [],
        error:
          error.code === "42883" || error.code === "42P01"
            ? `대화 상대를 읽을 수 없습니다. ${SQL_HINT}`
            : `대화 상대를 불러오지 못했습니다: ${error.message}`,
      };
    }

    const people: HubDirectoryPerson[] = [];
    for (const row of data ?? []) {
      const r = row as {
        id: string;
        email: string | null;
        display_name: string | null;
        role: string;
      };
      if (!isHubRole(r.role)) continue;
      people.push({
        id: r.id,
        email: r.email,
        displayName: r.display_name,
        role: r.role,
      });
    }
    return { people };
  } catch (e) {
    unstable_rethrow(e);
    return {
      people: [],
      error: e instanceof Error ? e.message : "대화 상대를 불러오지 못했습니다.",
    };
  }
}

/**
 * 내가 속한 채널 목록 (최근 메시지 미리보기 포함).
 */
export async function listMyChannels(): Promise<{
  channels: HubChannelSummary[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { channels: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId) {
    return { channels: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_channels")
      .select(
        `
        id,
        kind,
        title,
        updated_at,
        hub_channel_members (
          profile_id,
          last_read_at,
          profiles ( display_name, email )
        )
      `,
      )
      .order("updated_at", { ascending: false });

    if (error) {
      return {
        channels: [],
        error:
          error.code === "42P01" || error.code === "42501"
            ? `대화를 읽을 수 없습니다. ${SQL_HINT}`
            : `대화 목록을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const me = session.userId;
    const channelIds = (data ?? []).map(
      (row) => (row as { id: string }).id,
    );

    const previewByChannel = new Map<string, string>();
    const unreadByChannel = new Map<string, number>();
    if (channelIds.length > 0) {
      const { data: recentMsgs } = await supabase
        .from("hub_messages")
        .select("channel_id, body, created_at, created_by")
        .in("channel_id", channelIds)
        .order("created_at", { ascending: false })
        .limit(Math.min(channelIds.length * 40, 800));

      const myReadAt = new Map<string, string | null>();
      for (const row of data ?? []) {
        const r = row as {
          id: string;
          hub_channel_members?:
            | { profile_id: string; last_read_at: string | null }[]
            | null;
        };
        const mine = (r.hub_channel_members ?? []).find(
          (m) => m.profile_id === me,
        );
        myReadAt.set(r.id, mine?.last_read_at ?? null);
      }

      for (const msg of recentMsgs ?? []) {
        const m = msg as {
          channel_id: string;
          body: string;
          created_at: string;
          created_by: string | null;
        };
        if (!previewByChannel.has(m.channel_id)) {
          previewByChannel.set(m.channel_id, m.body);
        }
        if (m.created_by === me) continue;
        const readAt = myReadAt.get(m.channel_id);
        if (!readAt || m.created_at > readAt) {
          unreadByChannel.set(
            m.channel_id,
            (unreadByChannel.get(m.channel_id) ?? 0) + 1,
          );
        }
      }
    }

    const channels: HubChannelSummary[] = (data ?? []).map((row) => {
      const r = row as {
        id: string;
        kind: string;
        title: string | null;
        updated_at: string;
        hub_channel_members?:
          | {
              profile_id: string;
              last_read_at?: string | null;
              profiles:
                | { display_name: string | null; email: string | null }
                | { display_name: string | null; email: string | null }[]
                | null;
            }[]
          | null;
      };

      const members = Array.isArray(r.hub_channel_members)
        ? r.hub_channel_members
        : [];
      const memberCount = members.length;

      const others = members.filter((m) => m.profile_id !== me);
      const labels = others.map((m) => {
        const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
        return displayOf(p?.display_name, p?.email);
      });

      const kind: HubMessageKind = r.kind === "group" ? "group" : "dm";
      const peerLabel =
        kind === "group"
          ? (r.title && r.title.trim()) || "그룹"
          : labels.join(", ") || "대화";

      return {
        id: r.id,
        kind,
        title: r.title ?? "",
        updatedAt: r.updated_at,
        preview: previewByChannel.get(r.id) ?? null,
        peerLabel,
        memberCount,
        unreadCount: unreadByChannel.get(r.id) ?? 0,
      };
    });

    return { channels };
  } catch (e) {
    unstable_rethrow(e);
    return {
      channels: [],
      error: e instanceof Error ? e.message : "대화 목록을 불러오지 못했습니다.",
    };
  }
}

/**
 * 채널 상세 + 메시지.
 */
export async function getChannelThread(channelId: string): Promise<{
  channel: HubChannelDetail | null;
  messages: HubChannelMessage[];
  error?: string;
}> {
  if (!channelId) {
    return { channel: null, messages: [], error: "대화를 찾을 수 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { channel: null, messages: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId) {
    return { channel: null, messages: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data: ch, error: chError } = await supabase
      .from("hub_channels")
      .select(
        `
        id,
        kind,
        title,
        hub_channel_members (
          profile_id,
          profiles ( display_name, email )
        )
      `,
      )
      .eq("id", channelId)
      .maybeSingle();

    if (chError) {
      return {
        channel: null,
        messages: [],
        error:
          chError.code === "42P01" || chError.code === "42501"
            ? `대화를 읽을 수 없습니다. ${SQL_HINT}`
            : `대화를 불러오지 못했습니다: ${chError.message}`,
      };
    }
    if (!ch) {
      return {
        channel: null,
        messages: [],
        error: "대화가 없거나 권한이 없습니다.",
      };
    }

    const row = ch as {
      id: string;
      kind: string;
      title: string | null;
      hub_channel_members?:
        | {
            profile_id: string;
            profiles:
              | { display_name: string | null; email: string | null }
              | { display_name: string | null; email: string | null }[]
              | null;
          }[]
        | null;
    };

    const me = session.userId;
    const membersRaw = Array.isArray(row.hub_channel_members)
      ? row.hub_channel_members
      : [];
    const members = membersRaw.map((m) => {
      const p = Array.isArray(m.profiles) ? m.profiles[0] : m.profiles;
      return {
        id: m.profile_id,
        label: displayOf(p?.display_name, p?.email),
      };
    });
    const others = members.filter((m) => m.id !== me);
    const kind: HubMessageKind = row.kind === "group" ? "group" : "dm";
    const peerLabel =
      kind === "group"
        ? (row.title && row.title.trim()) || "그룹"
        : others.map((m) => m.label).join(", ") || "대화";

    const { data: msgData, error: msgError } = await supabase
      .from("hub_messages")
      .select(
        "id, channel_id, body, created_by, created_at, profiles ( display_name, email )",
      )
      .eq("channel_id", channelId)
      .order("created_at", { ascending: true })
      .limit(200);

    if (msgError) {
      return {
        channel: {
          id: row.id,
          kind,
          title: row.title ?? "",
          peerLabel,
          members,
        },
        messages: [],
        error: `메시지를 불러오지 못했습니다: ${msgError.message}`,
      };
    }

    const isAdmin = session.role === "admin";
    const messages: HubChannelMessage[] = (msgData ?? []).map((m) => {
      const mr = m as {
        id: string;
        channel_id: string;
        body: string;
        created_by: string | null;
        created_at: string;
        profiles:
          | { display_name: string | null; email: string | null }
          | { display_name: string | null; email: string | null }[]
          | null;
      };
      const p = Array.isArray(mr.profiles) ? mr.profiles[0] : mr.profiles;
      return {
        id: mr.id,
        channelId: mr.channel_id,
        body: mr.body,
        createdBy: mr.created_by,
        authorName: displayOf(p?.display_name, p?.email, "알 수 없음"),
        createdAt: mr.created_at,
        canEdit: mr.created_by === me || isAdmin,
      };
    });

    return {
      channel: {
        id: row.id,
        kind,
        title: row.title ?? "",
        peerLabel,
        members,
      },
      messages,
    };
  } catch (e) {
    unstable_rethrow(e);
    return {
      channel: null,
      messages: [],
      error: e instanceof Error ? e.message : "대화를 불러오지 못했습니다.",
    };
  }
}

export async function ensureDmChannel(otherId: string): Promise<{
  channelId: string | null;
  error?: string;
}> {
  if (!otherId) {
    return { channelId: null, error: "상대를 선택해 주세요." };
  }
  if (!isSupabaseConfigured()) {
    return { channelId: null, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { channelId: null, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase.rpc("ensure_dm_channel", {
      p_other_id: otherId,
    });

    if (error) {
      return {
        channelId: null,
        error:
          error.code === "42883"
            ? `DM을 열 수 없습니다. ${SQL_HINT}`
            : `DM을 열지 못했습니다: ${error.message}`,
      };
    }

    const channelId = typeof data === "string" ? data : String(data ?? "");
    if (!channelId) {
      return { channelId: null, error: "채널 id를 받지 못했습니다." };
    }
    return { channelId };
  } catch (e) {
    unstable_rethrow(e);
    return {
      channelId: null,
      error: e instanceof Error ? e.message : "DM을 열지 못했습니다.",
    };
  }
}

export async function createGroupChannel(
  title: string,
  memberIds: string[],
): Promise<{ channelId: string | null; error?: string }> {
  const trimmed = title.trim();
  if (!trimmed) {
    return { channelId: null, error: "그룹 이름을 입력해 주세요." };
  }
  if (!isSupabaseConfigured()) {
    return { channelId: null, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { channelId: null, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase.rpc("create_group_channel", {
      p_title: trimmed,
      p_member_ids: memberIds,
    });

    if (error) {
      return {
        channelId: null,
        error:
          error.code === "42883"
            ? `그룹을 만들 수 없습니다. ${SQL_HINT}`
            : `그룹을 만들지 못했습니다: ${error.message}`,
      };
    }

    const channelId = typeof data === "string" ? data : String(data ?? "");
    if (!channelId) {
      return { channelId: null, error: "채널 id를 받지 못했습니다." };
    }
    return { channelId };
  } catch (e) {
    unstable_rethrow(e);
    return {
      channelId: null,
      error: e instanceof Error ? e.message : "그룹을 만들지 못했습니다.",
    };
  }
}

/** 채널을 읽음으로 표시 (last_read_at = now). */
export async function markChannelRead(
  channelId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!channelId) return { ok: false, error: "대화를 찾을 수 없습니다." };
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase.rpc("mark_hub_channel_read", {
      p_channel_id: channelId,
    });
    if (error) {
      return {
        ok: false,
        error:
          error.code === "42883"
            ? `읽음 표시를 할 수 없습니다. ${SQL_HINT}`
            : `읽음 표시 실패: ${error.message}`,
      };
    }
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "읽음 표시에 실패했습니다.",
    };
  }
}

/** 내가 안 읽은 메시지 총합 (모바일 탭 뱃지용). */
export async function countMyUnreadMessages(): Promise<{
  total: number;
  error?: string;
}> {
  const { channels, error } = await listMyChannels();
  if (error) return { total: 0, error };
  return {
    total: channels.reduce((sum, ch) => sum + (ch.unreadCount || 0), 0),
  };
}

export async function sendChannelMessage(
  channelId: string,
  body: string,
): Promise<{ message: HubChannelMessage | null; error?: string }> {
  const text = body.trim();
  if (!channelId || !text) {
    return { message: null, error: "메시지를 입력해 주세요." };
  }
  if (text.length > 8000) {
    return { message: null, error: "메시지가 너무 깁니다." };
  }
  if (!isSupabaseConfigured()) {
    return { message: null, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId) {
    return { message: null, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_messages")
      .insert({
        channel_id: channelId,
        body: text,
        created_by: session.userId,
      })
      .select("id, channel_id, body, created_by, created_at")
      .single();

    if (error) {
      return {
        message: null,
        error:
          error.code === "42P01" || error.code === "42501"
            ? `메시지를 보낼 수 없습니다. ${SQL_HINT}`
            : `전송 실패: ${error.message}`,
      };
    }

    const row = data as {
      id: string;
      channel_id: string;
      body: string;
      created_by: string | null;
      created_at: string;
    };

    // Web Push (실패해도 전송 성공으로 처리)
    try {
      const { notifyChannelMessagePush } = await import("@/lib/hub/push");
      const author = session.displayName || session.email || "멤버";
      await notifyChannelMessagePush({
        channelId,
        title: author,
        body: text,
        url: `/hub/messages/${channelId}`,
      });
    } catch {
      /* ignore */
    }

    return {
      message: {
        id: row.id,
        channelId: row.channel_id,
        body: row.body,
        createdBy: row.created_by,
        authorName: session.displayName || session.email || "나",
        createdAt: row.created_at,
        canEdit: true,
      },
    };
  } catch (e) {
    unstable_rethrow(e);
    return {
      message: null,
      error: e instanceof Error ? e.message : "전송에 실패했습니다.",
    };
  }
}

export async function deleteChannelMessage(
  messageId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!messageId) {
    return { ok: false, error: "메시지를 찾을 수 없습니다." };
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
      .from("hub_messages")
      .delete()
      .eq("id", messageId);

    if (error) {
      return { ok: false, error: `삭제 실패: ${error.message}` };
    }
    return { ok: true };
  } catch (e) {
    unstable_rethrow(e);
    return {
      ok: false,
      error: e instanceof Error ? e.message : "삭제에 실패했습니다.",
    };
  }
}
