"use server";

import { revalidatePath } from "next/cache";
import {
  replaceDocumentPermissions,
  type DocumentPermissionInput,
} from "@/lib/hub/document-permissions";
import { isHubRole } from "@/lib/hub/document-permissions-shared";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

export type SaveDocumentPermissionsState = {
  ok?: boolean;
  error?: string;
  documentId?: string;
};

/** 관리자·임원이 문서 ACL을 저장합니다. Form: mode=acl|default */
export async function saveHubDocumentPermissionsAction(
  _prev: SaveDocumentPermissionsState,
  formData: FormData,
): Promise<SaveDocumentPermissionsState> {
  const documentId = String(formData.get("documentId") ?? "").trim();
  if (!documentId) {
    return { ok: false, error: "문서 ID가 없습니다." };
  }

  const mode = String(formData.get("mode") ?? "acl").trim();
  if (mode === "default") {
    const result = await replaceDocumentPermissions(documentId, []);
    if (!result.ok) {
      return { ok: false, error: result.error, documentId };
    }
    revalidatePath(`/hub/docs/${documentId}`);
    revalidatePath("/hub/docs");
    return { ok: true, documentId };
  }

  const entries: DocumentPermissionInput[] = [];

  for (const role of HUB_ROLES) {
    const canView = formData.get(`role_view_${role}`) === "on";
    const canEdit = formData.get(`role_edit_${role}`) === "on";
    if (canView || canEdit) {
      entries.push({
        role: role as HubRole,
        profileId: null,
        canView: canView || canEdit,
        canEdit: canEdit && (canView || canEdit),
      });
    }
  }

  const profileIds = formData.getAll("profileId").map(String);
  for (const profileId of profileIds) {
    const id = profileId.trim();
    if (!id) continue;
    const canView = formData.get(`profile_view_${id}`) === "on";
    const canEdit = formData.get(`profile_edit_${id}`) === "on";
    if (canView || canEdit) {
      entries.push({
        profileId: id,
        role: null,
        canView: canView || canEdit,
        canEdit: Boolean(canEdit),
      });
    }
  }

  // 역할 값 검증
  for (const e of entries) {
    if (e.role && !isHubRole(e.role)) {
      return { ok: false, error: "올바른 역할이 아닙니다.", documentId };
    }
  }

  const result = await replaceDocumentPermissions(documentId, entries);
  if (!result.ok) {
    return { ok: false, error: result.error, documentId };
  }

  revalidatePath(`/hub/docs/${documentId}`);
  revalidatePath("/hub/docs");
  return { ok: true, documentId };
}
