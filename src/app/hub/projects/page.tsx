import { HubProjects } from "@/components/hub/HubProjects";
import { HUB_MOCK_PROJECTS } from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";
import { listHubProjects } from "@/lib/hub/projects";

export default async function HubProjectsPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    await requireHubTabView("projects");
    const { projects, error } = await listHubProjects();
    return (
      <HubProjects
        mode="authenticated"
        initialProjects={projects.map((p) => ({
          id: p.id,
          name: p.name,
          summary: p.summary,
          status: p.status,
          memberCount: p.memberCount,
          updatedAt: p.updatedAt,
        }))}
        loadError={error ?? null}
      />
    );
  }

  return (
    <HubProjects
      mode="mock"
      initialProjects={HUB_MOCK_PROJECTS.map((p) => ({
        id: p.id,
        name: p.name,
        summary: p.summary,
        status: p.status,
        memberCount: p.memberIds.length,
        updatedAt: p.updatedAt,
      }))}
    />
  );
}
