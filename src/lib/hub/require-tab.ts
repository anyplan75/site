/**
 * 서버 페이지·액션에서 탭 보기/수정을 강제합니다.
 * UI 숨김만으로 끝내지 않습니다.
 */

import { redirect } from "next/navigation";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getMyHubTabPermissions } from "@/lib/hub/tab-permissions";
import {
  resolveTabAccess,
  tabEditDeniedMessage,
  tabViewDeniedMessage,
  type HubTabKey,
} from "@/lib/hub/tab-permissions-shared";
import type { HubRole } from "@/lib/hub/roles";

export type HubTabGate =
  | { ok: true; role: HubRole; canView: boolean; canEdit: boolean }
  | { ok: false; error: string };

export async function checkHubTabAccess(
  tab: HubTabKey,
  need: "view" | "edit" = "view",
): Promise<HubTabGate> {
  const session = await getHubAuthSession();
  const role = (session.role ?? "staff") as HubRole;

  if (session.authConfigured && !session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  const { map } = await getMyHubTabPermissions(role);
  const access = resolveTabAccess(map, tab);

  if (need === "view" && !access.canView) {
    return { ok: false, error: tabViewDeniedMessage(tab) };
  }
  if (need === "edit" && !access.canEdit) {
    return { ok: false, error: tabEditDeniedMessage(tab) };
  }

  return {
    ok: true,
    role,
    canView: access.canView,
    canEdit: access.canEdit,
  };
}

/** 보기 권한 없으면 /hub 로 보냄 */
export async function requireHubTabView(tab: HubTabKey): Promise<{
  role: HubRole;
  canEdit: boolean;
}> {
  const gate = await checkHubTabAccess(tab, "view");
  if (!gate.ok) {
    redirect("/hub");
  }
  return { role: gate.role, canEdit: gate.canEdit };
}

/** 수정 권한 없으면 에러 문자열 */
export async function requireHubTabEdit(
  tab: HubTabKey,
): Promise<{ ok: true; role: HubRole } | { ok: false; error: string }> {
  const gate = await checkHubTabAccess(tab, "edit");
  if (!gate.ok) {
    return { ok: false, error: gate.error };
  }
  return { ok: true, role: gate.role };
}
