"use server";

import { revalidatePath } from "next/cache";
import {
  inviteHubMember,
  type InviteMethod,
} from "@/lib/hub/invite";
import { updateMemberRole } from "@/lib/hub/members";
import { HUB_ROLES, type HubRole } from "@/lib/hub/roles";

export type UpdateRoleState = {
  ok?: boolean;
  error?: string;
  memberId?: string;
};

export type InviteMemberState = {
  ok?: boolean;
  error?: string;
  method?: InviteMethod;
  /** password 방식 성공 시 한 번만 표시 */
  temporaryPassword?: string;
  email?: string;
};

function isHubRole(value: string): value is HubRole {
  return (HUB_ROLES as readonly string[]).includes(value);
}

function isInviteMethod(value: string): value is InviteMethod {
  return value === "email_invite" || value === "password";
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

/** 관리자가 이메일로 멤버를 초대합니다. SERVICE_ROLE 은 서버 env만 사용합니다. */
export async function inviteHubMemberAction(
  _prev: InviteMemberState,
  formData: FormData,
): Promise<InviteMemberState> {
  const email = String(formData.get("email") ?? "").trim();
  const displayName = String(formData.get("displayName") ?? "").trim();
  const roleRaw = String(formData.get("role") ?? "").trim();
  const methodRaw = String(formData.get("method") ?? "email_invite").trim();

  if (!email) {
    return { ok: false, error: "이메일을 입력해 주세요." };
  }
  if (!isHubRole(roleRaw)) {
    return { ok: false, error: "올바른 역할을 선택해 주세요.", email };
  }
  if (!isInviteMethod(methodRaw)) {
    return { ok: false, error: "초대 방식을 선택해 주세요.", email };
  }

  const result = await inviteHubMember({
    email,
    displayName: displayName || undefined,
    role: roleRaw,
    method: methodRaw,
  });

  if (!result.ok) {
    return { ok: false, error: result.error, email, method: methodRaw };
  }

  revalidatePath("/hub/admin");
  return {
    ok: true,
    email,
    method: result.method,
    temporaryPassword: result.temporaryPassword,
  };
}
