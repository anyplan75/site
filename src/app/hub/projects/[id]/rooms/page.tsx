import { notFound, redirect } from "next/navigation";
import { HubProjectRooms } from "@/components/hub/HubProjectRooms";
import { HUB_MOCK_PROJECTS, HUB_MOCK_ROOMS } from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubProject } from "@/lib/hub/projects";
import { listProjectRooms } from "@/lib/hub/rooms";
import { canEditProject } from "@/lib/hub/roles";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubProjectRoomsPage({ params }: PageProps) {
  const { id: projectId } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { project, members, error: projectError } =
      await getHubProject(projectId);
    if (!project) {
      if (projectError?.includes("없거나")) notFound();
      return (
        <HubProjectRooms
          mode="authenticated"
          projectId={projectId}
          projectName="프로젝트"
          rooms={[]}
          canWrite={false}
          loadError={projectError ?? "프로젝트를 찾을 수 없습니다."}
        />
      );
    }

    const isMember =
      session.userId != null &&
      members.some((m) => m.profileId === session.userId);
    const canWrite =
      isMember ||
      (session.role != null && canEditProject(session.role));

    const { rooms, error } = await listProjectRooms(projectId);

    return (
      <HubProjectRooms
        mode="authenticated"
        projectId={project.id}
        projectName={project.name}
        rooms={rooms.map((r) => ({
          id: r.id,
          title: r.title,
          summary: r.summary,
          noteCount: r.noteCount,
          updatedAt: r.updatedAt,
        }))}
        canWrite={canWrite}
        loadError={error ?? null}
      />
    );
  }

  const mock = HUB_MOCK_PROJECTS.find((p) => p.id === projectId);
  if (!mock) redirect("/hub/projects");

  return (
    <HubProjectRooms
      mode="mock"
      projectId={mock.id}
      projectName={mock.name}
      rooms={HUB_MOCK_ROOMS.filter((r) => r.projectId === mock.id).map((r) => ({
        id: r.id,
        title: r.title,
        summary: r.summary,
        noteCount: r.noteCount,
        updatedAt: r.updatedAt,
      }))}
      canWrite
    />
  );
}
