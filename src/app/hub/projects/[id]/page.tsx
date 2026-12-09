import { notFound, redirect } from "next/navigation";
import { HubProjectDetail } from "@/components/hub/HubProjectDetail";
import {
  HUB_MOCK_MEMBERS,
  HUB_MOCK_PROJECTS,
  HUB_MOCK_SHARE_ITEMS,
} from "@/lib/hub/data";
import { getHubAuthSession } from "@/lib/hub/profile";
import {
  getHubProject,
  listAssignableMembers,
  listHubProjects,
} from "@/lib/hub/projects";
import type { HubProjectStatus } from "@/lib/hub/project-meta";
import { listShareItems } from "@/lib/hub/visibility";
import { canEditProject } from "@/lib/hub/roles";

type PageProps = {
  params: Promise<{ id: string }>;
};

export default async function HubProjectDetailPage({ params }: PageProps) {
  const { id } = await params;
  const session = await getHubAuthSession();

  if (session.authConfigured && session.signedIn) {
    const { project, members, error } = await getHubProject(id);
    if (!project) {
      if (error?.includes("없거나")) notFound();
      return (
        <HubProjectDetail
          mode="authenticated"
          project={{
            id,
            name: "프로젝트를 불러오지 못함",
            summary: "",
            status: "active",
            updatedAt: new Date().toISOString(),
          }}
          members={[]}
          assignable={[]}
          loadError={error ?? "프로젝트를 찾을 수 없습니다."}
        />
      );
    }

    const canEdit =
      session.role != null && canEditProject(session.role);
    const [assignableResult, shareResult, projectsResult] = await Promise.all([
      canEdit
        ? listAssignableMembers()
        : Promise.resolve({ members: [], error: undefined as string | undefined }),
      listShareItems({ projectId: id }),
      canEdit
        ? listHubProjects()
        : Promise.resolve({
            projects: [],
            error: undefined as string | undefined,
          }),
    ]);

    return (
      <HubProjectDetail
        mode="authenticated"
        project={{
          id: project.id,
          name: project.name,
          summary: project.summary,
          status: project.status,
          updatedAt: project.updatedAt,
        }}
        members={members.map((m) => ({
          profileId: m.profileId,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        }))}
        assignable={assignableResult.members.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        }))}
        shareItems={shareResult.items.map((i) => ({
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
        shareMembers={assignableResult.members.map((m) => ({
          id: m.id,
          email: m.email,
          displayName: m.displayName,
          role: m.role,
        }))}
        shareProjects={projectsResult.projects.map((p) => ({
          id: p.id,
          name: p.name,
        }))}
        shareError={
          [shareResult.error, projectsResult.error].filter(Boolean).join(" ") ||
          null
        }
        loadError={
          error || assignableResult.error
            ? [error, assignableResult.error].filter(Boolean).join(" ")
            : null
        }
      />
    );
  }

  const mock = HUB_MOCK_PROJECTS.find((p) => p.id === id);
  if (!mock) {
    redirect("/hub/projects");
  }

  const memberRows = mock.memberIds
    .map((memberId) => HUB_MOCK_MEMBERS.find((m) => m.id === memberId))
    .filter((m): m is (typeof HUB_MOCK_MEMBERS)[number] => Boolean(m))
    .map((m) => ({
      profileId: m.id,
      email: m.email,
      displayName: m.displayName,
      role: m.role,
    }));

  const shareItems = HUB_MOCK_SHARE_ITEMS.filter(
    (s) => s.projectId === mock.id,
  ).map((item) => ({
    id: item.id,
    kind: item.kind,
    title: item.title,
    body: item.body,
    whenLabel: item.whenLabel,
    place: item.place,
    status: item.status,
    projectId: item.projectId,
    audiences: [
      ...item.audienceProfileIds.map((pid) => {
        const m = HUB_MOCK_MEMBERS.find((x) => x.id === pid);
        return {
          type: "profile" as const,
          id: pid,
          label: m?.displayName || m?.email || "인원",
        };
      }),
      ...item.audienceProjectIds.map((pid) => {
        const p = HUB_MOCK_PROJECTS.find((x) => x.id === pid);
        return {
          type: "project" as const,
          id: pid,
          label: p?.name || "프로젝트",
        };
      }),
    ],
  }));

  return (
    <HubProjectDetail
      mode="mock"
      project={{
        id: mock.id,
        name: mock.name,
        summary: mock.summary,
        status: mock.status as HubProjectStatus,
        updatedAt: mock.updatedAt,
      }}
      members={memberRows}
      assignable={HUB_MOCK_MEMBERS.map((m) => ({
        id: m.id,
        email: m.email,
        displayName: m.displayName,
        role: m.role,
      }))}
      shareItems={shareItems}
      shareMembers={HUB_MOCK_MEMBERS.map((m) => ({
        id: m.id,
        email: m.email,
        displayName: m.displayName,
        role: m.role,
      }))}
      shareProjects={HUB_MOCK_PROJECTS.map((p) => ({
        id: p.id,
        name: p.name,
      }))}
    />
  );
}
