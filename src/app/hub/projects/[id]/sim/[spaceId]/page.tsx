import { notFound, redirect } from "next/navigation";
import { HubSimDetail } from "@/components/hub/HubSimDetail";
import {
  HUB_MOCK_PROJECTS,
  HUB_MOCK_SIM_CATALOG,
  HUB_MOCK_SIM_PLACEMENTS,
  HUB_MOCK_SIM_RULES,
  HUB_MOCK_SIM_SPACES,
} from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubProject } from "@/lib/hub/projects";
import { getSimSpace, listSimCatalog } from "@/lib/hub/sim";
import { canEditProject } from "@/lib/hub/roles";

type PageProps = { params: Promise<{ id: string; spaceId: string }> };

export default async function HubSimSpacePage({ params }: PageProps) {
  const { id: projectId, spaceId } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { project, members, error: projectError } =
      await getHubProject(projectId);
    if (!project) {
      if (projectError?.includes("없거나")) notFound();
      return (
        <HubSimDetail
          mode="authenticated"
          projectId={projectId}
          projectName="프로젝트"
          spaceId={spaceId}
          spaceTitle="시뮬 공간"
          spaceSummary=""
          widthCells={24}
          depthCells={16}
          catalog={[]}
          rules={[]}
          placements={[]}
          canWrite={false}
          loadError={projectError ?? "프로젝트를 찾을 수 없습니다."}
        />
      );
    }

    const [{ space, placements, error }, catalogResult] = await Promise.all([
      getSimSpace(spaceId),
      listSimCatalog(),
    ]);

    if (!space || space.projectId !== projectId) {
      if (error?.includes("없거나")) notFound();
      return (
        <HubSimDetail
          mode="authenticated"
          projectId={project.id}
          projectName={project.name}
          spaceId={spaceId}
          spaceTitle="시뮬 공간"
          spaceSummary=""
          widthCells={24}
          depthCells={16}
          catalog={[]}
          rules={[]}
          placements={[]}
          canWrite={false}
          loadError={error ?? "공간을 찾을 수 없습니다."}
        />
      );
    }

    const isMember =
      session.userId != null &&
      members.some((m) => m.profileId === session.userId);
    const canWrite =
      isMember || (session.role != null && canEditProject(session.role));

    return (
      <HubSimDetail
        mode="authenticated"
        projectId={project.id}
        projectName={project.name}
        spaceId={space.id}
        spaceTitle={space.title}
        spaceSummary={space.summary}
        widthCells={space.widthCells}
        depthCells={space.depthCells}
        catalog={catalogResult.items.map((c) => ({
          id: c.id,
          code: c.code,
          name: c.name,
          category: c.category,
          widthCells: c.widthCells,
          depthCells: c.depthCells,
        }))}
        rules={catalogResult.rules.map((r) => ({
          catalogId: r.catalogId,
          accessoryName: r.accessoryName,
          accessoryCategory: r.accessoryCategory,
          qtyPerUnit: r.qtyPerUnit,
        }))}
        placements={placements.map((p) => ({
          id: p.id,
          catalogId: p.catalogId,
          catalogName: p.catalogName,
          catalogCategory: p.catalogCategory,
          widthCells: p.widthCells,
          depthCells: p.depthCells,
          label: p.label,
          x: p.x,
          y: p.y,
          qty: p.qty,
        }))}
        canWrite={canWrite}
        loadError={
          [error, catalogResult.error].filter(Boolean).join(" ") || null
        }
      />
    );
  }

  const mockProject = HUB_MOCK_PROJECTS.find((p) => p.id === projectId);
  const mockSpace = HUB_MOCK_SIM_SPACES.find(
    (s) => s.id === spaceId && s.projectId === projectId,
  );
  if (!mockProject || !mockSpace) {
    redirect(`/hub/projects/${projectId}/sim`);
  }

  return (
    <HubSimDetail
      mode="mock"
      projectId={mockProject.id}
      projectName={mockProject.name}
      spaceId={mockSpace.id}
      spaceTitle={mockSpace.title}
      spaceSummary={mockSpace.summary}
      widthCells={mockSpace.widthCells}
      depthCells={mockSpace.depthCells}
      catalog={HUB_MOCK_SIM_CATALOG}
      rules={HUB_MOCK_SIM_RULES}
      placements={HUB_MOCK_SIM_PLACEMENTS.filter(
        (p) => p.spaceId === mockSpace.id,
      )}
      canWrite
    />
  );
}
