import { Suspense } from "react";
import { unstable_rethrow } from "next/navigation";
import { HubTabPermissions } from "@/components/hub/HubTabPermissions";
import { HUB_MOCK_MEMBERS } from "@/lib/hub/data";
import { hubMembersToRows } from "@/lib/hub/member-rows";
import type { HubMemberRow } from "@/lib/hub/member-rows";
import { listHubMembers } from "@/lib/hub/members";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";
import {
  listHubTabPermissionOverrides,
  getMyHubTabPermissions,
} from "@/lib/hub/tab-permissions";
import {
  resolveTabAccess,
  type HubMemberTabPermissionRow,
} from "@/lib/hub/tab-permissions-shared";

export default function HubPermissionsPage() {
  return (
    <Suspense
      fallback={
        <div className="space-y-3" aria-busy="true">
          <p className="text-sm font-medium tracking-wide text-accent">에니플랜</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight text-fg">
            탭 권한
          </h1>
          <p className="text-sm text-fg-muted">권한 화면 불러오는 중…</p>
        </div>
      }
    >
      <HubPermissionsContent />
    </Suspense>
  );
}

type PermissionsView = {
  mode: "authenticated" | "mock";
  members: HubMemberRow[];
  overrides: HubMemberTabPermissionRow[];
  loadError: string | null;
  canEdit: boolean;
};

async function HubPermissionsContent() {
  let view: PermissionsView;

  try {
    const session = await getHubAuthSession();

    if (session.authConfigured && session.signedIn) {
      await requireHubTabView("permissions");

      const [
        { members, error: membersError },
        { rows, error: rowsError },
        { map },
      ] = await Promise.all([
        listHubMembers({ allowExecutive: true }),
        listHubTabPermissionOverrides(),
        getMyHubTabPermissions(session.role),
      ]);

      const access = resolveTabAccess(map, "permissions");

      view = {
        mode: "authenticated",
        members: hubMembersToRows(members),
        overrides: rows,
        loadError: membersError ?? rowsError ?? null,
        canEdit: access.canEdit,
      };
    } else {
      view = {
        mode: "mock",
        members: HUB_MOCK_MEMBERS.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        })),
        overrides: [],
        loadError: null,
        canEdit: true,
      };
    }
  } catch (err) {
    unstable_rethrow(err);
    const message =
      err instanceof Error ? err.message : "알 수 없는 서버 오류";
    view = {
      mode: "authenticated",
      members: [],
      overrides: [],
      loadError: `권한 화면을 불러오지 못했습니다: ${message}`,
      canEdit: false,
    };
  }

  return (
    <HubTabPermissions
      mode={view.mode}
      members={view.members}
      overrides={view.overrides}
      loadError={view.loadError}
      canEdit={view.canEdit}
    />
  );
}
