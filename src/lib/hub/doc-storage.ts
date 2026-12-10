/**
 * 허브 문서 Supabase Storage 헬퍼.
 * 버킷: hub-docs · 경로: {documentId}/{safeFileName}
 */

import type { SupabaseClient } from "@supabase/supabase-js";

export const HUB_DOCS_BUCKET = "hub-docs";
export const HUB_DOCS_MAX_BYTES = 25 * 1024 * 1024;

const ALLOWED_MIME = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/zip",
  "application/x-zip-compressed",
  "text/plain",
  "text/csv",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "audio/mpeg",
  "audio/wav",
]);

export type UploadedDocFile = {
  storagePath: string;
  fileName: string;
  mimeType: string;
  byteSize: number;
};

/** 경로 조작을 막는 안전한 파일 이름 */
export function sanitizeDocFileName(name: string): string {
  const base = name.split(/[/\\]/).pop()?.trim() || "file";
  const cleaned = base
    .replace(/[^\w.\uac00-\ud7a3()\-[\] ]+/gi, "_")
    .replace(/\s+/g, " ")
    .slice(0, 120)
    .trim();
  return cleaned || "file";
}

export function validateDocUploadFile(file: File):
  | { ok: true }
  | { ok: false; error: string } {
  if (!file || file.size <= 0) {
    return { ok: false, error: "업로드할 파일을 선택해 주세요." };
  }
  if (file.size > HUB_DOCS_MAX_BYTES) {
    return {
      ok: false,
      error: "파일은 25MB 이하만 올릴 수 있습니다.",
    };
  }
  const mime = (file.type || "").trim().toLowerCase();
  if (!mime || !ALLOWED_MIME.has(mime)) {
    return {
      ok: false,
      error:
        "허용되지 않는 파일 형식입니다. PDF·Office·이미지·ZIP·텍스트 등을 올려 주세요.",
    };
  }
  return { ok: true };
}

/** FormData 에서 실제 파일이 있는지 확인 */
export function readOptionalUploadFile(
  formData: FormData,
  field = "file",
): File | null {
  const value = formData.get(field);
  if (!value || !(value instanceof File)) return null;
  if (!value.name || value.size <= 0) return null;
  return value;
}

export async function uploadHubDocFile(
  supabase: SupabaseClient,
  documentId: string,
  file: File,
): Promise<{ ok: true; value: UploadedDocFile } | { ok: false; error: string }> {
  const checked = validateDocUploadFile(file);
  if (!checked.ok) return checked;

  const safeName = sanitizeDocFileName(file.name);
  const unique = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}-${safeName}`;
  const storagePath = `${documentId}/${unique}`;
  const mimeType = file.type.trim().toLowerCase();

  const { error } = await supabase.storage
    .from(HUB_DOCS_BUCKET)
    .upload(storagePath, file, {
      contentType: mimeType,
      upsert: false,
      cacheControl: "3600",
    });

  if (error) {
    return {
      ok: false,
      error: `파일 업로드 실패: ${error.message}`,
    };
  }

  return {
    ok: true,
    value: {
      storagePath,
      fileName: safeName,
      mimeType,
      byteSize: file.size,
    },
  };
}

export async function removeHubDocFile(
  supabase: SupabaseClient,
  storagePath: string,
): Promise<void> {
  const path = storagePath.trim();
  if (!path) return;
  await supabase.storage.from(HUB_DOCS_BUCKET).remove([path]);
}

/** 문서 열람용 서명 URL (기본 1시간) */
export async function createHubDocSignedUrl(
  supabase: SupabaseClient,
  storagePath: string,
  expiresIn = 3600,
): Promise<string | null> {
  const path = storagePath.trim();
  if (!path) return null;
  const { data, error } = await supabase.storage
    .from(HUB_DOCS_BUCKET)
    .createSignedUrl(path, expiresIn);
  if (error || !data?.signedUrl) return null;
  return data.signedUrl;
}
