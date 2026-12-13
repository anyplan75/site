import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { checkCanEditHubDocument } from "@/lib/hub/document-permissions";
import { requireHubTabEdit } from "@/lib/hub/require-tab";
import {
  createHubDocSignedUrl,
  removeHubDocFile,
  uploadHubDocFile,
} from "@/lib/hub/doc-storage";
import {
  isDocumentSourceType,
  isHubVisibility,
  type DocumentInput,
  type DocumentSourceType,
  type HubDocumentRecord,
  type HubVisibility,
} from "@/lib/hub/document-shared";

export type {
  DocumentInput,
  DocumentSourceType,
  HubDocumentRecord,
  HubVisibility,
} from "@/lib/hub/document-shared";
export {
  DOCUMENT_SOURCE_LABEL,
  DOCUMENT_SOURCE_TYPES,
  HUB_VISIBILITIES,
  HUB_VISIBILITY_LABEL,
  getMockDocument,
  isDocumentSourceType,
  isHubVisibility,
  listMockDocuments,
} from "@/lib/hub/document-shared";

const SQL_HINT =
  "문서 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요.";

const DOC_SELECT =
  "id, title, summary, category, visibility, source_type, url, storage_path, file_name, mime_type, byte_size, updated_at, created_at";

type DocRow = {
  id: string;
  title: string;
  summary: string | null;
  category: string | null;
  visibility: string;
  source_type: string;
  url: string | null;
  storage_path: string | null;
  file_name: string | null;
  mime_type: string | null;
  byte_size: number | null;
  updated_at: string;
  created_at: string;
};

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
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

function mapRow(
  row: DocRow,
  openUrl: string,
): HubDocumentRecord | null {
  if (!isHubVisibility(row.visibility)) return null;
  if (!isDocumentSourceType(row.source_type)) return null;
  const url = row.url ?? "";
  const storagePath = row.storage_path ?? "";
  return {
    id: row.id,
    title: row.title,
    summary: row.summary ?? "",
    category: row.category ?? "일반",
    visibility: row.visibility,
    sourceType: row.source_type,
    url,
    storagePath,
    fileName: row.file_name ?? "",
    mimeType: row.mime_type ?? "",
    byteSize: row.byte_size ?? null,
    openUrl: openUrl || url,
    updated: toDateLabel(row.updated_at),
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

function tableMissing(error: { message: string; code?: string }) {
  return (
    error.message.includes("schema cache") ||
    error.code === "42P01" ||
    error.message.includes("does not exist")
  );
}

function storageColumnMissing(error: { message: string; code?: string }) {
  return (
    error.message.includes("storage_path") ||
    error.message.includes("file_name") ||
    error.message.includes("mime_type") ||
    error.message.includes("byte_size") ||
    error.code === "PGRST204"
  );
}

/**
 * 로그인 멤버 세션으로 문서 목록을 읽습니다.
 * RLS: hub_documents_select — 파트너는 all/partner 만.
 */
export async function listHubDocuments(): Promise<{
  documents: HubDocumentRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { documents: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { documents: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_documents")
      .select(DOC_SELECT)
      .order("updated_at", { ascending: false });

    if (error) {
      return {
        documents: [],
        error: tableMissing(error)
          ? `문서 테이블이 없습니다. ${SQL_HINT}`
          : storageColumnMissing(error)
            ? `문서 Storage 컬럼이 없습니다. ${SQL_HINT}`
            : error.code === "42501" || error.message.includes("policy")
              ? "문서를 읽을 권한이 없습니다. 역할과 hub_documents RLS를 확인해 주세요."
              : `문서를 불러오지 못했습니다: ${error.message}`,
      };
    }

    const documents = (data ?? [])
      .map((row) => mapRow(row as DocRow, (row as DocRow).url ?? ""))
      .filter((d): d is HubDocumentRecord => d !== null);

    return { documents };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { documents: [], error: message };
  }
}

export async function getHubDocument(id: string): Promise<{
  document: HubDocumentRecord | null;
  error?: string;
}> {
  if (!id) {
    return { document: null, error: "문서 ID가 없습니다." };
  }

  if (!isSupabaseConfigured()) {
    return { document: null, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { document: null, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_documents")
      .select(DOC_SELECT)
      .eq("id", id)
      .maybeSingle();

    if (error) {
      return {
        document: null,
        error: tableMissing(error)
          ? `문서 테이블이 없습니다. ${SQL_HINT}`
          : storageColumnMissing(error)
            ? `문서 Storage 컬럼이 없습니다. ${SQL_HINT}`
            : `문서를 불러오지 못했습니다: ${error.message}`,
      };
    }

    if (!data) return { document: null };

    const row = data as DocRow;
    let openUrl = row.url ?? "";
    if (row.storage_path) {
      const signed = await createHubDocSignedUrl(supabase, row.storage_path);
      if (signed) openUrl = signed;
    }

    return { document: mapRow(row, openUrl) };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { document: null, error: message };
  }
}

function normalizeInput(input: DocumentInput):
  | {
      ok: true;
      value: {
        title: string;
        summary: string;
        category: string;
        visibility: HubVisibility;
        source_type: DocumentSourceType;
        url: string;
        storage_path: string;
        file_name: string;
        mime_type: string;
        byte_size: number | null;
      };
    }
  | { ok: false; error: string } {
  const title = input.title.trim();
  const summary = input.summary.trim();
  const category = input.category.trim() || "일반";
  const url = input.url.trim();
  const storagePath = (input.storagePath ?? "").trim();
  const fileName = (input.fileName ?? "").trim();
  const mimeType = (input.mimeType ?? "").trim();
  const byteSize =
    typeof input.byteSize === "number" && Number.isFinite(input.byteSize)
      ? input.byteSize
      : null;

  if (!title) return { ok: false, error: "제목을 입력해 주세요." };
  if (title.length > 200) {
    return { ok: false, error: "제목은 200자 이하로 적어 주세요." };
  }
  if (summary.length > 2000) {
    return { ok: false, error: "요약은 2000자 이하로 적어 주세요." };
  }
  if (category.length > 80) {
    return { ok: false, error: "분류는 80자 이하로 적어 주세요." };
  }
  if (!isHubVisibility(input.visibility)) {
    return { ok: false, error: "공개 범위가 올바르지 않습니다." };
  }
  if (!isDocumentSourceType(input.sourceType)) {
    return { ok: false, error: "문서 종류가 올바르지 않습니다." };
  }
  if (url && !/^https?:\/\//i.test(url)) {
    return {
      ok: false,
      error: "주소는 http:// 또는 https:// 로 시작해 주세요.",
    };
  }
  if (url.length > 2000) {
    return { ok: false, error: "주소는 2000자 이하로 적어 주세요." };
  }
  if (input.sourceType === "file" && !storagePath && !url) {
    return {
      ok: false,
      error: "파일을 업로드하거나 파일 주소를 넣어 주세요.",
    };
  }

  return {
    ok: true,
    value: {
      title,
      summary,
      category,
      visibility: input.visibility,
      source_type: input.sourceType,
      url,
      storage_path: storagePath,
      file_name: fileName,
      mime_type: mimeType,
      byte_size: byteSize,
    },
  };
}

/** 관리자 세션으로 문서 등록. SERVICE_ROLE 불필요. */
export async function createHubDocument(
  input: DocumentInput,
  file?: File | null,
): Promise<{
  ok: boolean;
  id?: string;
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }
  const editGate = await requireHubTabEdit("docs");
  if (!editGate.ok) {
    return { ok: false, error: editGate.error };
  }

  const documentId = crypto.randomUUID();
  let uploadedPath = "";

  try {
    const supabase = await createBearerClient();
    let nextInput: DocumentInput = { ...input };

    if (file) {
      const uploaded = await uploadHubDocFile(supabase, documentId, file);
      if (!uploaded.ok) return { ok: false, error: uploaded.error };
      uploadedPath = uploaded.value.storagePath;
      nextInput = {
        ...nextInput,
        sourceType: "file",
        storagePath: uploaded.value.storagePath,
        fileName: uploaded.value.fileName,
        mimeType: uploaded.value.mimeType,
        byteSize: uploaded.value.byteSize,
      };
    }

    const normalized = normalizeInput(nextInput);
    if (!normalized.ok) {
      if (uploadedPath) await removeHubDocFile(supabase, uploadedPath);
      return { ok: false, error: normalized.error };
    }

    const { data, error } = await supabase
      .from("hub_documents")
      .insert({
        id: documentId,
        ...normalized.value,
        created_by: session.userId,
        updated_by: session.userId,
      })
      .select("id")
      .maybeSingle();

    if (error) {
      if (uploadedPath) await removeHubDocFile(supabase, uploadedPath);
      return {
        ok: false,
        error: tableMissing(error)
          ? `문서 테이블이 없습니다. ${SQL_HINT}`
          : storageColumnMissing(error)
            ? `문서 Storage 컬럼이 없습니다. ${SQL_HINT}`
            : error.code === "42501" || error.message.includes("policy")
              ? "문서 등록이 거부되었습니다. 관리자 역할과 hub_documents RLS를 확인해 주세요."
              : `문서 등록 실패: ${error.message}`,
      };
    }

    if (!data?.id) {
      if (uploadedPath) await removeHubDocFile(supabase, uploadedPath);
      return { ok: false, error: "문서가 저장되지 않았습니다." };
    }

    return { ok: true, id: data.id as string };
  } catch (err) {
    unstable_rethrow(err);
    if (uploadedPath) {
      try {
        const supabase = await createBearerClient();
        await removeHubDocFile(supabase, uploadedPath);
      } catch {
        /* 정리 실패는 무시 */
      }
    }
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

/** 관리자 세션으로 문서 수정. */
export async function updateHubDocument(
  id: string,
  input: DocumentInput,
  file?: File | null,
): Promise<{ ok: boolean; error?: string }> {
  if (!id) return { ok: false, error: "문서 ID가 없습니다." };

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }
  const docEdit = await checkCanEditHubDocument(id);
  if (!docEdit.canEdit) {
    return {
      ok: false,
      error: docEdit.error ?? "이 문서를 수정할 권한이 없습니다.",
    };
  }

  let uploadedPath = "";

  try {
    const supabase = await createBearerClient();
    const { data: existing, error: existingError } = await supabase
      .from("hub_documents")
      .select("id, storage_path, file_name, mime_type, byte_size")
      .eq("id", id)
      .maybeSingle();

    if (existingError) {
      return {
        ok: false,
        error: tableMissing(existingError)
          ? `문서 테이블이 없습니다. ${SQL_HINT}`
          : `문서를 찾지 못했습니다: ${existingError.message}`,
      };
    }
    if (!existing) {
      return { ok: false, error: "문서를 찾지 못했거나 수정 권한이 없습니다." };
    }

    const prevPath = String(
      (existing as { storage_path?: string }).storage_path ?? "",
    ).trim();
    let nextInput: DocumentInput = {
      ...input,
      storagePath:
        input.storagePath ??
        String((existing as { storage_path?: string }).storage_path ?? ""),
      fileName:
        input.fileName ??
        String((existing as { file_name?: string }).file_name ?? ""),
      mimeType:
        input.mimeType ??
        String((existing as { mime_type?: string }).mime_type ?? ""),
      byteSize:
        input.byteSize !== undefined
          ? input.byteSize
          : ((existing as { byte_size?: number | null }).byte_size ?? null),
    };

    if (file) {
      const uploaded = await uploadHubDocFile(supabase, id, file);
      if (!uploaded.ok) return { ok: false, error: uploaded.error };
      uploadedPath = uploaded.value.storagePath;
      nextInput = {
        ...nextInput,
        sourceType: "file",
        storagePath: uploaded.value.storagePath,
        fileName: uploaded.value.fileName,
        mimeType: uploaded.value.mimeType,
        byteSize: uploaded.value.byteSize,
      };
    } else if (input.clearStorage) {
      nextInput = {
        ...nextInput,
        storagePath: "",
        fileName: "",
        mimeType: "",
        byteSize: null,
      };
    }

    const normalized = normalizeInput(nextInput);
    if (!normalized.ok) {
      if (uploadedPath) await removeHubDocFile(supabase, uploadedPath);
      return { ok: false, error: normalized.error };
    }

    const { data, error } = await supabase
      .from("hub_documents")
      .update({
        ...normalized.value,
        updated_by: session.userId,
      })
      .eq("id", id)
      .select("id")
      .maybeSingle();

    if (error) {
      if (uploadedPath) await removeHubDocFile(supabase, uploadedPath);
      return {
        ok: false,
        error: tableMissing(error)
          ? `문서 테이블이 없습니다. ${SQL_HINT}`
          : storageColumnMissing(error)
            ? `문서 Storage 컬럼이 없습니다. ${SQL_HINT}`
            : error.code === "42501" || error.message.includes("policy")
              ? "문서 수정이 거부되었습니다. 관리자 역할과 hub_documents RLS를 확인해 주세요."
              : `문서 수정 실패: ${error.message}`,
      };
    }

    if (!data) {
      if (uploadedPath) await removeHubDocFile(supabase, uploadedPath);
      return {
        ok: false,
        error: "문서를 찾지 못했거나 수정 권한이 없습니다.",
      };
    }

    // 새 업로드·파일 제거 시 이전 Storage 객체 정리
    if (prevPath && prevPath !== normalized.value.storage_path) {
      await removeHubDocFile(supabase, prevPath);
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    if (uploadedPath) {
      try {
        const supabase = await createBearerClient();
        await removeHubDocFile(supabase, uploadedPath);
      } catch {
        /* 정리 실패는 무시 */
      }
    }
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}

/** 관리자 세션으로 문서 삭제. */
export async function deleteHubDocument(
  id: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!id) return { ok: false, error: "문서 ID가 없습니다." };

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }
  const docEdit = await checkCanEditHubDocument(id);
  if (!docEdit.canEdit) {
    return {
      ok: false,
      error: docEdit.error ?? "이 문서를 삭제할 권한이 없습니다.",
    };
  }

  try {
    const supabase = await createBearerClient();
    const { data: existing } = await supabase
      .from("hub_documents")
      .select("storage_path")
      .eq("id", id)
      .maybeSingle();
    const storagePath = String(
      (existing as { storage_path?: string } | null)?.storage_path ?? "",
    ).trim();

    const { error } = await supabase.from("hub_documents").delete().eq("id", id);

    if (error) {
      return {
        ok: false,
        error: tableMissing(error)
          ? `문서 테이블이 없습니다. ${SQL_HINT}`
          : error.code === "42501" || error.message.includes("policy")
            ? "문서 삭제가 거부되었습니다. 관리자 역할과 hub_documents RLS를 확인해 주세요."
            : `문서 삭제 실패: ${error.message}`,
      };
    }

    if (storagePath) {
      await removeHubDocFile(supabase, storagePath);
    }

    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { ok: false, error: message };
  }
}
