import { HubNotices } from "@/components/hub/HubNotices";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listMockNotices } from "@/lib/hub/notice-shared";
import { listHubNotices } from "@/lib/hub/notices";
import { requireHubTabView } from "@/lib/hub/require-tab";

export default async function HubNoticesPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    await requireHubTabView("notices");
    const { notices, error } = await listHubNotices();
    return (
      <HubNotices
        mode="authenticated"
        notices={notices}
        loadError={error ?? null}
      />
    );
  }

  // mock: 전체 더미를 넘기고 클라이언트 역할로 다시 필터
  return <HubNotices mode="mock" notices={listMockNotices("staff")} />;
}
