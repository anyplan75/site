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
  partner: "파트너",
};

export type HubSection =
  | "home"
  | "notices"
  | "docs"
  | "schedule"
  | "projects"
  | "messages"
  | "assistant"
  | "bidding"
  | "onbid"
  | "admin"
  | "permissions";

/** 역할별 메뉴 노출 (탭 권한 덮어쓰기 없을 때 기본값) */
export const HUB_ROLE_SECTIONS: Record<HubRole, HubSection[]> = {
  admin: [
    "home",
    "notices",
    "docs",
    "schedule",
    "projects",
    "messages",
    "assistant",
    "bidding",
    "onbid",
    "admin",
    "permissions",
  ],
  executive: [
    "home",
    "notices",
    "docs",
    "schedule",
    "projects",
    "messages",
    "assistant",
    "bidding",
    "onbid",
    "permissions",
  ],
  staff: [
    "home",
    "notices",
    "docs",
    "schedule",
    "projects",
    "messages",
    "assistant",
    "bidding",
    "onbid",
  ],
  partner: ["home", "docs", "schedule", "projects", "messages", "assistant"],
};

/** 역할별 쓰기(게시·업로드 안내) 가능 여부 — UI 표시용 (탭 권한 없으면 관리자만) */
export function canManageContent(role: HubRole): boolean {
  return role === "admin";
}

/** 관리자 화면(/hub/admin) 접근 — 초대·역할 변경 */
export function canAccessAdmin(role: HubRole): boolean {
  return role === "admin";
}

/** 탭·문서 권한 지정 UI — 관리자·임원 */
export function canManagePermissions(role: HubRole): boolean {
  return role === "admin" || role === "executive";
}

/** 프로젝트 생성 — 관리자만 */
export function canCreateProject(role: HubRole): boolean {
  return role === "admin";
}

/** 프로젝트 수정·멤버 배정 — 관리자·임원 */
export function canEditProject(role: HubRole): boolean {
  return role === "admin" || role === "executive";
}

export function canSeeNotices(role: HubRole): boolean {
  return HUB_ROLE_SECTIONS[role].includes("notices");
}

/** 나라장터 입찰 메뉴 — 사내(관리자·임원·사원), 파트너 제외 */
export function canAccessBidding(role: HubRole): boolean {
  return HUB_ROLE_SECTIONS[role].includes("bidding");
}

/** 온비드 공매·불용품 메뉴 — 입찰과 동일 역할 */
export function canAccessOnbid(role: HubRole): boolean {
  return HUB_ROLE_SECTIONS[role].includes("onbid");
}

/** 입찰 수집·설정 변경 — 관리자만 */
export function canManageBiddingCollect(role: HubRole): boolean {
  return role === "admin";
}

/** 온비드 수집·설정 변경 — 관리자만 */
export function canManageOnbidCollect(role: HubRole): boolean {
  return role === "admin";
}

export function roleBlurb(role: HubRole): string {
  switch (role) {
    case "admin":
      return "멤버 역할·프로젝트·공지·문서·일정·메시지를 관리하는 권한입니다. 「관리」에서 역할을 바꿀 수 있습니다.";
    case "executive":
      return "공지·진행·메시지와 프로젝트 정보·멤버 배정을 확인·수정할 수 있습니다.";
    case "staff":
      return "일상 업무에 쓰는 공지·문서·일정·입찰·메시지와 본인이 속한 프로젝트를 확인합니다.";
    case "partner":
      return "협력에 필요한 문서·일정·메시지와 배정된 프로젝트를 봅니다. 사내 전체 공지·입찰 메뉴는 열리지 않습니다.";
  }
}
