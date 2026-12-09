"use server";

import { revalidatePath } from "next/cache";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";
import { updateMemberRole } from "@/lib/hub/members";

export type UpdateRoleState = {
  ok?: boolean;
  error?: string;
  memberId?: string;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

/** 관리자가 멤버 역할을 바꿉니다. mock 모드에서는 호출하지 않습니다. */
export async function updateHubMemberRoleAction(
  _prev: UpdateRoleState,
  formData: FormData,
): Promise<UpdateRoleState> {
  const memberId = String(formData.get("memberId") ?? "").trim();
  const roleRaw = String(formData.get("role") ?? "").trim();

  if (!memberId) {
    return { ok: false, error: "멤버 ID가 없습니다." };
  }
  if (!isHubRole(roleRaw)) {
    return { ok: false, error: "올바른 역할을 선택해 주세요.", memberId };
  }

  const result = await updateMemberRole(memberId, roleRaw);
  if (!result.ok) {
    return { ok: false, error: result.error, memberId };
  }

  revalidatePath("/hub/admin");
  return { ok: true, memberId };
}
