import { redirect } from "next/navigation";
import { HubAssistant } from "@/components/hub/HubAssistant";
import {
  getAiAssistantStatus,
  getAiThread,
  listAiThreads,
  listRecentAiTurns,
} from "@/lib/hub/ai-assistant";
import { getHubAuthSession } from "@/lib/hub/profile";
import { requireHubTabView } from "@/lib/hub/require-tab";
import { listAssignableMembers, listHubProjects } from "@/lib/hub/projects";
import { canEditProject } from "@/lib/hub/roles";
import { isAiTask, type AiTask } from "@/lib/hub/ai-shared";

type PageProps = {
  searchParams: Promise<{ thread?: string }>;
};

export default async function HubAssistantPage({ searchParams }: PageProps) {
  const session = await getHubAuthSession();
  const params = await searchParams;

  if (session.authConfigured && !session.signedIn) {
    redirect("/login");
  }

  if (session.signedIn) {
    await requireHubTabView("assistant");
  }

  const status = getAiAssistantStatus();
  const canSeeUsage = Boolean(session.signedIn);
  const canRegisterSchedule = Boolean(
    session.signedIn && session.role && canEditProject(session.role),
  );

  let turns: Awaited<ReturnType<typeof listRecentAiTurns>>["turns"] = [];
  let turnsError: string | null = null;
  let threads: Awaited<ReturnType<typeof listAiThreads>>["threads"] = [];
  let threadsError: string | null = null;
  let messages: Awaited<ReturnType<typeof getAiThread>>["messages"] = [];
  let activeTask: AiTask = "chat";
  const requestedThread = (params.thread ?? "").trim() || null;
  let activeThreadId: string | null = null;
  let scheduleMembers: Awaited<
    ReturnType<typeof listAssignableMembers>
  >["members"] = [];
  let scheduleProjects: { id: string; name: string }[] = [];

  if (session.signedIn) {
    const [turnsResult, threadsResult, membersResult, projectsResult] =
      await Promise.all([
        listRecentAiTurns(12),
        listAiThreads(24),
        canRegisterSchedule
          ? listAssignableMembers()
          : Promise.resolve({ members: [], error: undefined as string | undefined }),
        canRegisterSchedule
          ? listHubProjects()
          : Promise.resolve({ projects: [], error: undefined as string | undefined }),
      ]);
    turns = turnsResult.turns;
    turnsError = turnsResult.error ?? null;
    threads = threadsResult.threads;
    threadsError = threadsResult.error ?? null;
    scheduleMembers = membersResult.members;
    scheduleProjects = projectsResult.projects.map((p) => ({
      id: p.id,
      name: p.name,
    }));

    if (requestedThread) {
      const detail = await getAiThread(requestedThread);
      if (detail.thread) {
        activeThreadId = detail.thread.id;
        messages = detail.messages;
        activeTask = detail.thread.task;
      } else if (detail.error) {
        threadsError = detail.error;
      }
    }
  }

  return (
    <HubAssistant
      configured={status.configured && session.signedIn}
      providers={status.providers}
      statusHint={
        !session.signedIn
          ? "로그인 후 AI 비서를 사용할 수 있습니다."
          : status.hint
      }
      turns={turns}
      turnsError={turnsError}
      canSeeUsage={canSeeUsage}
      canRegisterSchedule={canRegisterSchedule}
      threads={threads}
      threadsError={threadsError}
      activeThreadId={activeThreadId}
      messages={messages}
      activeTask={isAiTask(activeTask) ? activeTask : "chat"}
      currentUserId={session.userId}
      scheduleMembers={scheduleMembers}
      scheduleProjects={scheduleProjects}
    />
  );
}
