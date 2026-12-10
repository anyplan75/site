import { redirect } from "next/navigation";
import { HubAssistant } from "@/components/hub/HubAssistant";
import {
  getAiAssistantStatus,
  getAiThread,
  listAiThreads,
  listRecentAiTurns,
} from "@/lib/hub/ai-assistant";
import { getHubAuthSession } from "@/lib/hub/profile";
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

  if (session.signedIn) {
    const [turnsResult, threadsResult] = await Promise.all([
      listRecentAiTurns(12),
      listAiThreads(24),
    ]);
    turns = turnsResult.turns;
    turnsError = turnsResult.error ?? null;
    threads = threadsResult.threads;
    threadsError = threadsResult.error ?? null;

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
    />
  );
}
