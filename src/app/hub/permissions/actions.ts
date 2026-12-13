"use server";

import { revalidatePath } from "next/cache";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";
import { saveMemberTabPermissions } from "@/lib/hub/tab-permissions";
import {
  HUB_TAB_KEYS,
  type HubTabKey,
} from "@/lib/hub/tab-permissions-shared";

export type SaveTabPermissionsState = {
  ok?: boolean;
  error?: string;
  profileId?: string;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function isHubTabKey(value: string): value is HubTabKey {
  return (HUB_TAB_KEYS as readonly string[]).includes(value);
}

/** 관리자·임원이 구성원 탭 권한을 저장합니다. */
export async function saveHubTabPermissionsAction(
  _prev: SaveTabPermissionsState,
  formData: FormData,
): Promise<SaveTabPermissionsState> {
  const profileId = String(formData.get("profileId") ?? "").trim();
  const roleRaw = String(formData.get("memberRole") ?? "").trim();

  if (!profileId) {
    return { ok: false, error: "멤버 ID가 없습니다." };
  }
  if (!isHubRole(roleRaw)) {
    return { ok: false, error: "멤버 역할이 올바르지 않습니다.", profileId };
  }

  const entries: { tab: HubTabKey; canView: boolean; canEdit: boolean }[] =
    [];

  for (const tab of HUB_TAB_KEYS) {
    // 홈은 UI에서 비활성(체크 미전송) → 항상 보기만
    if (tab === "home") {
      entries.push({ tab, canView: true, canEdit: false });
      continue;
    }
    const canView = formData.get(`view_${tab}`) === "on";
    const canEdit = formData.get(`edit_${tab}`) === "on";
    if (!isHubTabKey(tab)) continue;
    entries.push({ tab, canView, canEdit: canEdit && canView });
  }

  const result = await saveMemberTabPermissions(profileId, roleRaw, entries);
  if (!result.ok) {
    return { ok: false, error: result.error, profileId };
  }

  revalidatePath("/hub/permissions");
  revalidatePath("/hub");
  return { ok: true, profileId };
}
