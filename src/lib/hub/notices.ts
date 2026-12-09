import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  isNoticeAudience,
  type HubNoticeRecord,
  type NoticeAudience,
  type NoticeInput,
} from "@/lib/hub/notice-shared";

export type {
  HubNoticeRecord,
  NoticeAudience,
  NoticeInput,
} from "@/lib/hub/notice-shared";
export {
  NOTICE_AUDIENCES,
  NOTICE_AUDIENCE_LABEL,
  getMockNotice,
  isNoticeAudience,
  listMockNotices,
} from "@/lib/hub/notice-shared";

/** 쿠키 세션 → Bearer 클라이언트 (RLS에 auth.uid() 전달) */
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

function toDateLabel(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function mapRow(row: {
  id: string;
  title: string;
  body: string;
  audience: string;
  pinned: boolean;
  published_at: string;
  updated_at: string | null;
}): HubNoticeRecord | null {
  if (!isNoticeAudience(row.audience)) return null;
  return {
    id: row.id,
    title: row.title,
    body: row.body,
    audience: row.audience,
    pinned: Boolean(row.pinned),
    date: toDateLabel(row.published_at),
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

/**
 * 로그인한 멤버 세션으로 공지 목록을 읽습니다.
 * RLS: notices_select_authenticated — 파트너는 all/partner 만.
 * SERVICE_ROLE 불필요.
 */
export async function listHubNotices(): Promise<{
  notices: HubNoticeRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { notices: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { notices: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("notices")
      .select(
        "id, title, body, audience, pinned, published_at, updated_at",
      )
      .order("pinned", { ascending: false })
      .order("published_at", { ascending: false });

    if (error) {
      return {
        notices: [],
        error:
          error.message.includes("schema cache") ||
          error.code === "42P01" ||
          error.message.includes("does not exist")
            ? "공지 테이블이 없습니다. supabase/notices.sql 을 SQL Editor에서 실행해 주세요."
            : error.message.includes("policy") || error.code === "42501"
              ? "공지를 읽을 권한이 없습니다. 역할과 notices RLS를 확인해 주세요."
              : `공지를 불러오지 못했습니다: ${error.message}`,
      };
    }

    const notices = (data ?? [])
      .map((row) =>
        mapRow(
          row as {
            id: string;
            title: string;
            body: string;
            audience: string;
            pinned: boolean;
            published_at: string;
            updated_at: string | null;
          },
        ),
      )
      .filter((n): n is HubNoticeRecord => n !== null);

    return { notices };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { notices: [], error: message };
  }
}

/**
 * 단건 조회. RLS가 막는 행은 null.
 */
export async function getHubNotice(id: string): Promise<{
  notice: HubNoticeRecord | null;
  error?: string;
}> {
  if (!id) {
    return { notice: null, error: "공지 ID가 없습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { notice: null, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { notice: null, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("notices")
      .select(
        "id, title, body, audience, pinned, published_at, updated_at",
      )
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return {
        notice: null,
        error:
          error.message.includes("schema cache") ||
          error.code === "42P01" ||
          error.message.includes("does not exist")
            ? "공지 테이블이 없습니다. supabase/notices.sql 을 SQL Editor에서 실행해 주세요."
            : `공지를 불러오지 못했습니다: ${error.message}`,
      };
    }

    if (!data) {
      return { notice: null };
    }

    return {
      notice: mapRow(
        data as {
          id: string;
          title: string;
          body: string;
          audience: string;
          pinned: boolean;
          published_at: string;
          updated_at: string | null;
        },
      ),
    };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { notice: null, error: message };
  }
}

function normalizeInput(input: NoticeInput): {
  ok: true;
  value: {
    title: string;
    body: string;
    audience: NoticeAudience;
    pinned: boolean;
    published_at: string;
  };
} | { ok: false; error: string } {
  const title = input.title.trim();
  const body = input.body.trim();
  if (!title) return { ok: false, error: "제목을 입력해 주세요." };
  if (!body) return { ok: false, error: "본문을 입력해 주세요." };
  if (!isNoticeAudience(input.audience)) {
    return { ok: false, error: "공개 대상이 올바르지 않습니다." };
  }

  let published_at = new Date().toISOString();
  if (input.publishedAt?.trim()) {
    const parsed = new Date(input.publishedAt);
    if (Number.isNaN(parsed.getTime())) {
      return { ok: false, error: "게시일이 올바르지 않습니다." };
    }
    published_at = parsed.toISOString();
  }

  return {
    ok: true,
    value: {
      title,
      body,
      audience: input.audience,
      pinned: Boolean(input.pinned),
      published_at,
    },
  };
}

/**
 * 관리자 세션으로 공지 작성.
 * RLS: notices_insert_admin — SERVICE_ROLE 불필요.
 */
export async function createHubNotice(input: NoticeInput): Promise<{
  ok: boolean;
  id?: string;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 공지를 작성할 수 있습니다." };
  }

  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("notices")
      .insert({
        ...normalized.value,
        created_by: session.userId,
        updated_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.message.includes("schema cache") ||
          error.code === "42P01" ||
          error.message.includes("does not exist")
            ? "공지 테이블이 없습니다. supabase/notices.sql 을 SQL Editor에서 실행해 주세요."
            : error.code === "42501" || error.message.includes("policy")
              ? "공지 작성이 거부되었습니다. 관리자 역할과 notices RLS를 확인해 주세요."
              : `공지 작성 실패: ${error.message}`,
      };
    }

    if (!data?.id) {
      return { ok: false, error: "공지가 저장되지 않았습니다." };
    }

    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

/**
 * 관리자 세션으로 공지 수정.
 * RLS: notices_update_admin — SERVICE_ROLE 불필요.
 */
export async function updateHubNotice(
  id: string,
  input: NoticeInput,
): Promise<{ ok: boolean; error?: string }> {
  if (!id) {
    return { ok: false, error: "공지 ID가 없습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || session.role !== "admin") {
    return { ok: false, error: "관리자만 공지를 수정할 수 있습니다." };
  }

  const normalized = normalizeInput(input);
  if (!normalized.ok) return { ok: false, error: normalized.error };

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("notices")
      .update({
        ...normalized.value,
        updated_by: session.userId,
      })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      return {
        ok: false,
        error:
          error.message.includes("schema cache") ||
          error.code === "42P01" ||
          error.message.includes("does not exist")
            ? "공지 테이블이 없습니다. supabase/notices.sql 을 SQL Editor에서 실행해 주세요."
            : error.code === "42501" || error.message.includes("policy")
              ? "공지 수정이 거부되었습니다. 관리자 역할과 notices RLS를 확인해 주세요."
              : `공지 수정 실패: ${error.message}`,
      };
    }

    if (!data) {
      return {
        ok: false,
        error: "공지를 찾지 못했거나 수정 권한이 없습니다.",
      };
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
