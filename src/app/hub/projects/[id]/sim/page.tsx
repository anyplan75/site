import { notFound, redirect } from "next/navigation";
import { HubSimSpaces } from "@/components/hub/HubSimSpaces";
import { HUB_MOCK_PROJECTS, HUB_MOCK_SIM_SPACES } from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubProject } from "@/lib/hub/projects";
import { listSimSpaces } from "@/lib/hub/sim";
import { canEditProject } from "@/lib/hub/roles";

type PageProps = { params: Promise<{ id: string }> };

export default async function HubSimSpacesPage({ params }: PageProps) {
  const { id: projectId } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { project, members, error: projectError } =
      await getHubProject(projectId);
    if (!project) {
      if (projectError?.includes("없거나")) notFound();
      return (
        <HubSimSpaces
          mode="authenticated"
          projectId={projectId}
          projectName="프로젝트"
          spaces={[]}
          canWrite={false}
          loadError={projectError ?? "프로젝트를 찾을 수 없습니다."}
        />
      );
    }

    const isMember =
      session.userId != null &&
      members.some((m) => m.profileId === session.userId);
    const canWrite =
      isMember || (session.role != null && canEditProject(session.role));

    const { spaces, error } = await listSimSpaces(projectId);

    return (
      <HubSimSpaces
        mode="authenticated"
        projectId={project.id}
        projectName={project.name}
        spaces={spaces.map((s) => ({
          id: s.id,
          title: s.title,
          summary: s.summary,
          widthCells: s.widthCells,
          depthCells: s.depthCells,
          placementCount: s.placementCount,
          updatedAt: s.updatedAt,
        }))}
        canWrite={canWrite}
        loadError={error ?? null}
      />
    );
  }

  const mock = HUB_MOCK_PROJECTS.find((p) => p.id === projectId);
  if (!mock) redirect("/hub/projects");

  return (
    <HubSimSpaces
      mode="mock"
      projectId={mock.id}
      projectName={mock.name}
      spaces={HUB_MOCK_SIM_SPACES.filter((s) => s.projectId === mock.id).map(
        (s) => ({
          id: s.id,
          title: s.title,
          summary: s.summary,
          widthCells: s.widthCells,
          depthCells: s.depthCells,
          placementCount: s.placementCount,
          updatedAt: s.updatedAt,
        }),
      )}
      canWrite
    />
  );
}
