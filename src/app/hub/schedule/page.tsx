import { HubSchedule } from "@/components/hub/HubSchedule";
import {
  HUB_MOCK_MEMBERS,
  HUB_MOCK_PROJECTS,
  HUB_MOCK_SHARE_ITEMS,
} from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { listHubProjects, listAssignableMembers } from "@/lib/hub/projects";
import { requireHubTabView } from "@/lib/hub/require-tab";
import { listShareItems } from "@/lib/hub/visibility";
import { canEditProject } from "@/lib/hub/roles";

function mockShareViews() {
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

export default async function HubSchedulePage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { canEdit: canEditSchedule } = await requireHubTabView("schedule");
    const { items, error } = await listShareItems();
    const canEdit =
      canEditSchedule ||
      (session.role != null && canEditProject(session.role));

    const [membersResult, projectsResult] = canEdit
      ? await Promise.all([listAssignableMembers(), listHubProjects()])
      : [
          { members: [], error: undefined as string | undefined },
          { projects: [], error: undefined as string | undefined },
        ];

    return (
      <HubSchedule
        mode="authenticated"
        items={items.map((i) => ({
          id: i.id,
          kind: i.kind,
          title: i.title,
          body: i.body,
          whenLabel: i.whenLabel,
          place: i.place,
          status: i.status,
          projectId: i.projectId,
          audiences: i.audiences,
        }))}
        members={membersResult.members.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        }))}
        projects={projectsResult.projects.map((p) => ({
          id: p.id,
          name: p.name,
        }))}
        loadError={
          [error, membersResult.error, projectsResult.error]
            .filter(Boolean)
            .join(" ") || null
        }
      />
    );
  }

  return (
    <HubSchedule
      mode="mock"
      items={mockShareViews()}
      members={HUB_MOCK_MEMBERS.map((m) => ({
        id: m.id,
        email: m.email,
        displayName: m.displayName,
        role: m.role,
      }))}
      projects={HUB_MOCK_PROJECTS.map((p) => ({
        id: p.id,
        name: p.name,
      }))}
    />
  );
}
