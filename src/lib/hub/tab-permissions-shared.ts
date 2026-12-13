/**
 * 탭 권한 — 클라이언트·서버 공용 (순수 타입·기본값).
 * next/headers·Supabase 서버 클라이언트를 여기에 넣지 마세요.
 */

import {
  HUB_ROLE_SECTIONS,
  type HubRole,
  type HubSection,
} from "@/lib/hub/roles";

/** 권한 매트릭스에 나오는 탭 (홈 포함) */
export const HUB_TAB_KEYS = [
  "home",
  "notices",
  "docs",
  "schedule",
  "projects",
  "messages",
  "assistant",
  "bidding",
  "onbid",
  "estimates",
  "admin",
  "permissions",
] as const;

export type HubTabKey = (typeof HUB_TAB_KEYS)[number];

export const HUB_TAB_LABEL: Record<HubTabKey, string> = {
  home: "홈",
  notices: "공지",
  docs: "문서",
  schedule: "일정",
  projects: "프로젝트",
  messages: "메시지",
  assistant: "AI 에이전트",
  bidding: "입찰",
  onbid: "온비드",
  estimates: "견적",
  admin: "관리",
  permissions: "권한",
};

export type HubTabAccess = {
  canView: boolean;
  canEdit: boolean;
  isOverride: boolean;
};

export type HubTabPermissionMap = Record<HubTabKey, HubTabAccess>;

export type HubMemberTabPermissionRow = {
  profileId: string;
  tab: HubTabKey;
  canView: boolean;
  canEdit: boolean;
};

export function isHubTabKey(value: string): value is HubTabKey {
  return (HUB_TAB_KEYS as readonly string[]).includes(value);
}

/** 역할 기본 — 보기 (HUB_ROLE_SECTIONS + estimates/permissions) */
export function defaultTabCanView(role: HubRole, tab: HubTabKey): boolean {
  if (tab === "home") return true;
  if (tab === "estimates") {
    return HUB_ROLE_SECTIONS[role].includes("docs");
  }
  if (tab === "permissions") {
    return role === "admin" || role === "executive";
  }
  return HUB_ROLE_SECTIONS[role].includes(tab as HubSection);
}

/** 역할 기본 — 수정 */
export function defaultTabCanEdit(role: HubRole, tab: HubTabKey): boolean {
  if (role === "admin") {
    return tab !== "home";
  }
  if (role === "executive") {
    return tab === "schedule" || tab === "projects" || tab === "permissions";
  }
  return false;
}

export function buildDefaultTabPermissionMap(
  role: HubRole,
): HubTabPermissionMap {
  const map = {} as HubTabPermissionMap;
  for (const tab of HUB_TAB_KEYS) {
    map[tab] = {
      canView: defaultTabCanView(role, tab),
      canEdit: defaultTabCanEdit(role, tab),
      isOverride: false,
    };
  }
  return map;
}

/** 네비에 쓸 보기 가능 섹션 목록 */
export function viewableSectionsFromMap(
  map: HubTabPermissionMap,
): HubSection[] {
  const sections: HubSection[] = [];
  for (const tab of HUB_TAB_KEYS) {
    if (!map[tab].canView) continue;
    if (tab === "estimates") continue;
    sections.push(tab as HubSection);
  }
  return sections;
}

export function tabViewDeniedMessage(tab: HubTabKey): string {
  return `「${HUB_TAB_LABEL[tab]}」 탭 보기 권한이 없습니다.`;
}

export function tabEditDeniedMessage(tab: HubTabKey): string {
  return `「${HUB_TAB_LABEL[tab]}」 탭 수정 권한이 없습니다.`;
}

export function resolveTabAccess(
  map: HubTabPermissionMap,
  tab: HubTabKey,
): HubTabAccess {
  return map[tab] ?? { canView: false, canEdit: false, isOverride: false };
}
