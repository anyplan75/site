"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  createHubDocument,
  deleteHubDocument,
  updateHubDocument,
} from "@/lib/hub/documents";
import {
  isDocumentSourceType,
  isHubVisibility,
} from "@/lib/hub/document-shared";
import { readOptionalUploadFile } from "@/lib/hub/doc-storage";

export type DocumentFormState = {
  ok?: boolean;
  error?: string;
};

function readDocumentFields(formData: FormData) {
  const title = String(formData.get("title") ?? "");
  const summary = String(formData.get("summary") ?? "");
  const category = String(formData.get("category") ?? "일반");
  const visibilityRaw = String(formData.get("visibility") ?? "internal").trim();
  const sourceTypeRaw = String(formData.get("sourceType") ?? "link").trim();
  const url = String(formData.get("url") ?? "");
  const clearStorage = String(formData.get("clearStorage") ?? "") === "1";

  if (!isHubVisibility(visibilityRaw)) {
    return { error: "올바른 공개 범위를 선택해 주세요." } as const;
  }
  if (!isDocumentSourceType(sourceTypeRaw)) {
    return { error: "올바른 문서 종류를 선택해 주세요." } as const;
  }

  return {
    title,
    summary,
    category,
    visibility: visibilityRaw,
    sourceType: sourceTypeRaw,
    url,
    clearStorage,
  } as const;
}

/** 관리자가 문서를 등록합니다. */
export async function createHubDocumentAction(
  _prev: DocumentFormState,
  formData: FormData,
): Promise<DocumentFormState> {
  const fields = readDocumentFields(formData);
  if ("error" in fields) {
    return { ok: false, error: fields.error };
  }

  const file = readOptionalUploadFile(formData, "file");
  const result = await createHubDocument(fields, file);
  if (!result.ok || !result.id) {
    return { ok: false, error: result.error ?? "저장에 실패했습니다." };
  }

  revalidatePath("/hub");
  revalidatePath("/hub/docs");
  revalidatePath(`/hub/docs/${result.id}`);
  redirect(`/hub/docs/${result.id}`);
}

/** 관리자가 문서를 수정합니다. */
export async function updateHubDocumentAction(
  _prev: DocumentFormState,
  formData: FormData,
): Promise<DocumentFormState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { ok: false, error: "문서 ID가 없습니다." };
  }

  const fields = readDocumentFields(formData);
  if ("error" in fields) {
    return { ok: false, error: fields.error };
  }

  const file = readOptionalUploadFile(formData, "file");
  // 웹 링크로 바꾸면 Storage 첨부는 제거
  const clearStorage =
    fields.clearStorage || (fields.sourceType === "link" && !file);
  const result = await updateHubDocument(
    id,
    { ...fields, clearStorage },
    file,
  );
  if (!result.ok) {
    return { ok: false, error: result.error ?? "저장에 실패했습니다." };
  }

  revalidatePath("/hub");
  revalidatePath("/hub/docs");
  revalidatePath(`/hub/docs/${id}`);
  revalidatePath(`/hub/docs/${id}/edit`);
  redirect(`/hub/docs/${id}`);
}

/** 관리자가 문서를 삭제합니다. */
export async function deleteHubDocumentAction(
  _prev: DocumentFormState,
  formData: FormData,
): Promise<DocumentFormState> {
  const id = String(formData.get("id") ?? "").trim();
  if (!id) {
    return { ok: false, error: "문서 ID가 없습니다." };
  }

  const result = await deleteHubDocument(id);
  if (!result.ok) {
    return { ok: false, error: result.error ?? "삭제에 실패했습니다." };
  }

  revalidatePath("/hub");
  revalidatePath("/hub/docs");
  redirect("/hub/docs");
}
