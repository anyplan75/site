"use server";

import { revalidatePath } from "next/cache";
import {
  createShareItem,
  deleteShareItem,
  updateShareItemAudiences,
} from "@/lib/hub/visibility";
import {
  isHubShareKind,
  isHubShareStatus,
} from "@/lib/hub/visibility-meta";

export type VisibilityActionState = {
  ok?: boolean;
  error?: string;
  id?: string;
};

function collectMulti(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((v) => String(v).trim())
    .filter(Boolean);
}

function revalidateSharePaths(projectId?: string | null) {
  revalidatePath("/hub/schedule");
  revalidatePath("/hub/projects");
  if (projectId) {
    revalidatePath(`/hub/projects/${projectId}`);
  }
}

/** 관리자·임원: 일정/업무 생성 + 공개 대상(인원·프로젝트 그룹) */
export async function createShareItemAction(
  _prev: VisibilityActionState,
  formData: FormData,
): Promise<VisibilityActionState> {
  const kindRaw = String(formData.get("kind") ?? "").trim();
  const statusRaw = String(formData.get("status") ?? "예정").trim();
  const projectId = String(formData.get("projectId") ?? "").trim() || null;

  if (!isHubShareKind(kindRaw)) {
    return { ok: false, error: "일정 또는 업무를 선택해 주세요." };
  }
  if (!isHubShareStatus(statusRaw)) {
    return { ok: false, error: "상태 값이 올바르지 않습니다." };
  }

  const result = await createShareItem({
    kind: kindRaw,
    title: String(formData.get("title") ?? ""),
    body: String(formData.get("body") ?? ""),
    whenLabel: String(formData.get("whenLabel") ?? ""),
    place: String(formData.get("place") ?? ""),
    status: statusRaw,
    projectId,
    profileIds: collectMulti(formData, "profileIds"),
    projectGroupIds: collectMulti(formData, "projectGroupIds"),
  });

  if (!result.ok) {
    return { ok: false, error: result.error };
  }

  revalidateSharePaths(projectId);
  return { ok: true, id: result.id };
}

/** 공개 대상만 다시 설정 */
export async function updateShareAudiencesAction(
  _prev: VisibilityActionState,
  formData: FormData,
): Promise<VisibilityActionState> {
  const itemId = String(formData.get("itemId") ?? "").trim();
  const projectId = String(formData.get("projectId") ?? "").trim() || null;

  const result = await updateShareItemAudiences({
    itemId,
    profileIds: collectMulti(formData, "profileIds"),
    projectGroupIds: collectMulti(formData, "projectGroupIds"),
  });

  if (!result.ok) {
    return { ok: false, error: result.error, id: itemId };
  }

  revalidateSharePaths(projectId);
  return { ok: true, id: itemId };
}

/** 항목 삭제 */
export async function deleteShareItemAction(
  _prev: VisibilityActionState,
  formData: FormData,
): Promise<VisibilityActionState> {
  const itemId = String(formData.get("itemId") ?? "").trim();
  const projectId = String(formData.get("projectId") ?? "").trim() || null;

  const result = await deleteShareItem(itemId);
  if (!result.ok) {
    return { ok: false, error: result.error, id: itemId };
  }

  revalidateSharePaths(projectId);
  return { ok: true, id: itemId };
}
