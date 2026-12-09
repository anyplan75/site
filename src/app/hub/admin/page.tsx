import { redirect } from "next/navigation";
import {
  HubAdmin,
  hubMembersToRows,
} from "@/components/hub/HubAdmin";
import { HUB_MOCK_MEMBERS } from "@/lib/hub/data";
import { listHubMembers } from "@/lib/hub/members";
import { getHubAuthSession } from "@/lib/hub/profile";

export default async function HubAdminPage() {
  const session = await getHubAuthSession();

  // Auth 연결 + 로그인: 서버에서 관리자만 통과
  if (session.authConfigured && session.signedIn) {
    if (session.role !== "admin") {
      redirect("/hub");
    }

    const { members, error } = await listHubMembers();
    return (
      <HubAdmin
        mode="authenticated"
        initialMembers={hubMembersToRows(members)}
        loadError={error ?? null}
      />
    );
  }

  // mock / Auth 미설정: 클라이언트에서 mock 역할=관리자일 때만 UI 표시
  return (
    <HubAdmin
      mode="mock"
      initialMembers={HUB_MOCK_MEMBERS.map((m) => ({
        id: m.id,
        email: m.email,
        displayName: m.displayName,
        role: m.role,
      }))}
    />
  );
}
