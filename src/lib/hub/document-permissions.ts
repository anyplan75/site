/**
 * 문서 항목 권한 — 서버 전용.
 * 클라이언트는 document-permissions-shared 만 import.
 */

import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  isHubRole,
  type HubDocumentPermissionEntry,
} from "@/lib/hub/document-permissions-shared";
import type { HubRole } from "@/lib/hub/roles";

export type {
  HubDocumentPermissionEntry,
  HubDocumentPermissionSubject,
} from "@/lib/hub/document-permissions-shared";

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

function mapRow(raw: {
  id: string;
  document_id: string;
  profile_id: string | null;
  role: string | null;
  can_view: boolean;
  can_edit: boolean;
}): HubDocumentPermissionEntry | null {
  const role =
    raw.role && isHubRole(raw.role) ? (raw.role as HubRole) : null;
  if (!raw.profile_id && !role) return null;
  return {
    id: raw.id,
    documentId: raw.document_id,
    profileId: raw.profile_id,
    role,
    canView: raw.can_view,
    canEdit: raw.can_edit,
  };
}

export async function listDocumentPermissions(
  documentId: string,
): Promise<{ rows: HubDocumentPermissionEntry[]; error?: string }> {
  if (!documentId) {
    return { rows: [], error: "문서 ID가 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { rows: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { rows: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_document_permissions")
      .select("id, document_id, profile_id, role, can_view, can_edit")
      .eq("document_id", documentId);

    if (error) {
      if (
        error.message.includes("hub_document_permissions") ||
        error.code === "42P01" ||
        error.code === "PGRST205"
      ) {
        return { rows: [] };
      }
      return {
        rows: [],
        error:
          error.code === "42501" || error.message.includes("policy")
            ? "문서 권한을 읽을 수 없습니다."
            : `문서 권한을 불러오지 못했습니다: ${error.message}`,
      };
    }

    const rows = (data ?? [])
      .map((r) =>
        mapRow(
          r as {
            id: string;
            document_id: string;
            profile_id: string | null;
            role: string | null;
            can_view: boolean;
            can_edit: boolean;
          },
        ),
      )
      .filter((r): r is HubDocumentPermissionEntry => r !== null);

    return { rows };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { rows: [], error: message };
  }
}

/** RPC 또는 정책으로 현재 사용자가 이 문서를 수정할 수 있는지 */
export async function checkCanEditHubDocument(
  documentId: string,
): Promise<{ canEdit: boolean; error?: string }> {
  if (!isSupabaseConfigured()) {
    return { canEdit: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { canEdit: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase.rpc("can_edit_hub_document", {
      p_document_id: documentId,
    });
    if (error) {
      // 마이그레이션 전: 탭 수정(관리자 기본)으로 폴백하지 않고 false + 안내
      if (
        error.code === "42883" ||
        error.message.includes("can_edit_hub_document")
      ) {
        return { canEdit: session.role === "admin" };
      }
      return { canEdit: false, error: error.message };
    }
    return { canEdit: Boolean(data) };
  } catch (err) {
    unstable_rethrow(err);
    return {
      canEdit: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}

export type DocumentPermissionInput = {
  profileId?: string | null;
  role?: HubRole | null;
  canView: boolean;
  canEdit: boolean;
};

/**
 * 문서 ACL을 통째로 교체합니다.
 * 빈 배열이면 모든 덮어쓰기를 지워 visibility·탭 기본으로 복원.
 */
export async function replaceDocumentPermissions(
  documentId: string,
  entries: DocumentPermissionInput[],
): Promise<{ ok: true } | { ok: false; error: string }> {
  if (!documentId) {
    return { ok: false, error: "문서 ID가 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (
    !session.signedIn ||
    (session.role !== "admin" && session.role !== "executive")
  ) {
    return {
      ok: false,
      error: "관리자·임원만 문서 항목 권한을 바꿀 수 있습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();

    const { error: delError } = await supabase
      .from("hub_document_permissions")
      .delete()
      .eq("document_id", documentId);
    if (delError) {
      return { ok: false, error: `기존 권한 삭제 실패: ${delError.message}` };
    }

    const rows = entries
      .map((e) => {
        const profileId = e.profileId?.trim() || null;
        const role = e.role && isHubRole(e.role) ? e.role : null;
        if ((profileId && role) || (!profileId && !role)) return null;
        const canView = e.canView;
        const canEdit = e.canEdit && canView;
        if (!canView && !canEdit) return null;
        return {
          document_id: documentId,
          profile_id: profileId,
          role,
          can_view: canView,
          can_edit: canEdit,
          updated_by: session.userId,
        };
      })
      .filter((r): r is NonNullable<typeof r> => r !== null);

    if (rows.length > 0) {
      const { error: insError } = await supabase
        .from("hub_document_permissions")
        .insert(rows);
      if (insError) {
        return { ok: false, error: `권한 저장 실패: ${insError.message}` };
      }
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "알 수 없는 오류",
    };
  }
}
