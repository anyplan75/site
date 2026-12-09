/** 에니플랜 멤버 허브 역할 — Auth 전 mock / 로그인 후 profiles.role */

export const HUB_ROLES = [
  "admin",
  "executive",
  "staff",
  "partner",
] as const;

export type HubRole = (typeof HUB_ROLES)[number];

/** 서버가 역할을 어디서 읽었는지 — 클라이언트 배너·디버깅용 */
export type HubRoleSource =
  | "profiles-rpc"
  | "profiles-select"
  | "fallback-staff"
  | "none";

export const HUB_ROLE_LABEL: Record<HubRole, string> = {
  admin: "관리자",
  executive: "임원",
  staff: "사원",
  partner: "업무협조",
};

export type HubSection = "home" | "notices" | "docs" | "schedule" | "admin";

/** 역할별 메뉴 노출 */
export const HUB_ROLE_SECTIONS: Record<HubRole, HubSection[]> = {
  admin: ["home", "notices", "docs", "schedule", "admin"],
  executive: ["home", "notices", "docs", "schedule"],
  staff: ["home", "notices", "docs", "schedule"],
  partner: ["home", "docs", "schedule"],
};

/** 역할별 쓰기(게시·업로드 안내) 가능 여부 — UI 표시용 */
export function canManageContent(role: HubRole): boolean {
  return role === "admin";
}

/** 관리자 화면(/hub/admin) 접근 */
export function canAccessAdmin(role: HubRole): boolean {
  return role === "admin";
}

export function canSeeNotices(role: HubRole): boolean {
  return HUB_ROLE_SECTIONS[role].includes("notices");
}

export function roleBlurb(role: HubRole): string {
  switch (role) {
    case "admin":
      return "멤버 역할·공지·문서·일정을 관리하는 권한입니다. 「관리」에서 역할을 바꿀 수 있습니다.";
    case "executive":
      return "공지와 진행 상황을 중심으로 열람합니다. 의사결정에 필요한 맥락을 빠르게 모아 둡니다.";
    case "staff":
      return "일상 업무에 쓰는 공지·문서·일정을 확인합니다.";
    case "partner":
      return "협력에 필요한 문서와 일정만 보입니다. 사내 전체 공지 메뉴는 열리지 않습니다.";
  }
}
