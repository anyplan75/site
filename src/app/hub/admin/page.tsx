import { Suspense } from "react";
import { redirect, unstable_rethrow } from "next/navigation";
import { HubAdmin } from "@/components/hub/HubAdmin";
import { HUB_MOCK_MEMBERS } from "@/lib/hub/data";
import { hubMembersToRows } from "@/lib/hub/member-rows";
import { listHubMembers } from "@/lib/hub/members";
import { getHubAuthSession } from "@/lib/hub/profile";
import type { HubMemberRow } from "@/lib/hub/member-rows";

/**
 * Cache Components: 세션·멤버 조회는 페이지 top-level await 금지.
 * Suspense 안에서만 connection()/cookies() 를 건드립니다.
 * (top-level 이면 소프트 내비 시 검은 화면 digest 로 터질 수 있음)
 */
export default function HubAdminPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3" aria-busy="true">
          <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
            멤버·역할 관리
          </h1>
          <p className="text-sm text-fg-muted">관리 화면 불러오는 중…</p>
        </div>
      }
    >
      <HubAdminContent />
    </Suspense>
  );
}

type AdminViewProps = {
  mode: "authenticated" | "mock";
  serverAllowed?: boolean;
  initialMembers: HubMemberRow[];
  loadError?: string | null;
};

async function HubAdminContent() {
  let view: AdminViewProps;

  try {
    const session = await getHubAuthSession();

    // Auth 연결 + 로그인: 서버에서 관리자만 통과
    if (session.authConfigured && session.signedIn) {
      if (session.role !== "admin") {
        redirect("/hub");
      }

      const { members, error } = await listHubMembers();
      view = {
        mode: "authenticated",
        serverAllowed: true,
        initialMembers: hubMembersToRows(members),
        loadError: error ?? null,
      };
    } else {
      // mock / Auth 미설정: 클라이언트에서 mock 역할=관리자일 때만 UI 표시
      view = {
        mode: "mock",
        initialMembers: HUB_MOCK_MEMBERS.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        })),
      };
    }
  } catch (err) {
    // redirect·notFound·prerender postpone 등은 다시 던짐
    unstable_rethrow(err);

    const message =
      err instanceof Error ? err.message : "알 수 없는 서버 오류";

    view = {
      mode: "authenticated",
      serverAllowed: true,
      initialMembers: [],
      loadError: `관리 화면을 불러오지 못했습니다: ${message}`,
    };
  }

  return (
    <HubAdmin
      mode={view.mode}
      serverAllowed={view.serverAllowed}
      initialMembers={view.initialMembers}
      loadError={view.loadError}
    />
  );
}
