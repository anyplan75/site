import { HubHome } from "@/components/hub/HubHome";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listMockDocuments } from "@/lib/hub/document-shared";
import { listHubDocuments } from "@/lib/hub/documents";
import { listMockNotices } from "@/lib/hub/notice-shared";
import { listHubNotices } from "@/lib/hub/notices";
import {
  HUB_MOCK_MEMBERS,
  HUB_MOCK_PROJECTS,
  HUB_MOCK_SHARE_ITEMS,
} from "@/lib/hub/data";
import { listShareItems } from "@/lib/hub/visibility";

function mockShareForHome() {
  return HUB_MOCK_SHARE_ITEMS.map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    body: item.body,
    whenLabel: item.whenLabel,
    place: item.place,
    status: item.status,
    projectId: item.projectId,
    audiences: [
      ...item.audienceProfileIds.map((id) => {
        const m = HUB_MOCK_MEMBERS.find((x) => x.id === id);
        return {
          type: "profile" as const,
          id,
          label: m?.displayName || m?.email || "인원",
        };
      }),
      ...item.audienceProjectIds.map((id) => {
        const p = HUB_MOCK_PROJECTS.find((x) => x.id === id);
        return {
          type: "project" as const,
          id,
          label: p?.name || "프로젝트",
        };
      }),
    ],
  }));
}

export default async function HubPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const [noticesResult, docsResult, shareResult] = await Promise.all([
      listHubNotices(),
      listHubDocuments(),
      listShareItems(),
    ]);

    return (
      <HubHome
        noticesMode="authenticated"
        notices={noticesResult.notices}
        noticesError={noticesResult.error ?? null}
        docsMode="authenticated"
        documents={docsResult.documents}
        docsError={docsResult.error ?? null}
        scheduleMode="authenticated"
        scheduleItems={shareResult.items.map((i) => ({
          id: i.id,
          kind: i.kind,
          title: i.title,
          whenLabel: i.whenLabel,
          status: i.status,
        }))}
        scheduleError={shareResult.error ?? null}
      />
    );
  }

  return (
    <HubHome
      noticesMode="mock"
      notices={listMockNotices("staff")}
      docsMode="mock"
      documents={listMockDocuments("staff")}
      scheduleMode="mock"
      scheduleItems={mockShareForHome().map((i) => ({
        id: i.id,
        kind: i.kind,
        title: i.title,
        whenLabel: i.whenLabel,
        status: i.status,
      }))}
    />
  );
}
