import { notFound, redirect } from "next/navigation";
import { HubRoomDetail } from "@/components/hub/HubRoomDetail";
import {
  HUB_MOCK_NOTES,
  HUB_MOCK_PROJECTS,
  HUB_MOCK_ROOMS,
} from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import { getHubProject } from "@/lib/hub/projects";
import { getProjectRoom } from "@/lib/hub/rooms";
import { canEditProject } from "@/lib/hub/roles";

type PageProps = {
  params: Promise<{ id: string; roomId: string }>;
};

export default async function HubRoomDetailPage({ params }: PageProps) {
  const { id: projectId, roomId } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { project, members, error: projectError } =
      await getHubProject(projectId);
    if (!project) {
      if (projectError?.includes("없거나")) notFound();
      return (
        <HubRoomDetail
          mode="authenticated"
          projectId={projectId}
          projectName="프로젝트"
          roomId={roomId}
          roomTitle="회의실"
          roomSummary=""
          notes={[]}
          canWrite={false}
          loadError={projectError ?? "프로젝트를 찾을 수 없습니다."}
        />
      );
    }

    const { room, notes, error } = await getProjectRoom(roomId);
    if (!room || room.projectId !== projectId) {
      if (error?.includes("없거나")) notFound();
      return (
        <HubRoomDetail
          mode="authenticated"
          projectId={project.id}
          projectName={project.name}
          roomId={roomId}
          roomTitle="회의실"
          roomSummary=""
          notes={[]}
          canWrite={false}
          loadError={error ?? "회의실을 찾을 수 없습니다."}
        />
      );
    }

    const isMember =
      session.userId != null &&
      members.some((m) => m.profileId === session.userId);
    const canWrite =
      isMember ||
      (session.role != null && canEditProject(session.role));

    return (
      <HubRoomDetail
        mode="authenticated"
        projectId={project.id}
        projectName={project.name}
        roomId={room.id}
        roomTitle={room.title}
        roomSummary={room.summary}
        notes={notes.map((n) => ({
          id: n.id,
          body: n.body,
          isDecision: n.isDecision,
          authorName: n.authorName,
          createdAt: n.createdAt,
          canEdit: n.canEdit,
        }))}
        canWrite={canWrite}
        loadError={error ?? null}
      />
    );
  }

  const mockProject = HUB_MOCK_PROJECTS.find((p) => p.id === projectId);
  const mockRoom = HUB_MOCK_ROOMS.find(
    (r) => r.id === roomId && r.projectId === projectId,
  );
  if (!mockProject || !mockRoom) {
    redirect(`/hub/projects/${projectId}/rooms`);
  }

  return (
    <HubRoomDetail
      mode="mock"
      projectId={mockProject.id}
      projectName={mockProject.name}
      roomId={mockRoom.id}
      roomTitle={mockRoom.title}
      roomSummary={mockRoom.summary}
      notes={HUB_MOCK_NOTES.filter((n) => n.roomId === mockRoom.id).map(
        (n) => ({
          id: n.id,
          body: n.body,
          isDecision: n.isDecision,
          authorName: n.authorName,
          createdAt: n.createdAt,
          canEdit: true,
        }),
      )}
      canWrite
    />
  );
}
