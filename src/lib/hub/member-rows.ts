import type { HubRole } from "@/lib/hub/roles";

/** 관리 화면 테이블에 넘기는 멤버 한 줄 (서버·클라이언트 공용) */
export type HubMemberRow = {
  id: string;
  email: string | null;
  displayName: string | null;
  role: HubRole;
};

/**
 * HubMember(또는 동일 형태) → 관리 UI row.
 * 순수 변환이라 서버 컴포넌트·클라이언트 모두에서 호출 가능합니다.
 * ("use client" 모듈에 두면 서버에서 호출 시 런타임 오류가 납니다.)
 */
export function hubMembersToRows(
  members: Array<{
    id: string;
    email: string | null;
    displayName: string | null;
    role: HubRole;
  }>,
): HubMemberRow[] {
  return members.map((m) => ({
    id: m.id,
    email: m.email,
    displayName: m.displayName,
    role: m.role,
  }));
}
