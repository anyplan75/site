import { redirect } from "next/navigation";
import { HubAssistant } from "@/components/hub/HubAssistant";
import {
  getAiAssistantStatus,
  listRecentAiTurns,
} from "@/lib/hub/ai-assistant";
import { getHubAuthSession } from "@/lib/hub/profile";

export default async function HubAssistantPage() {
  const session = await getHubAuthSession();

  if (session.authConfigured && !session.signedIn) {
    redirect("/login");
  }

  const status = getAiAssistantStatus();
  const canSeeUsage =
    session.signedIn &&
    (session.role === "admin" || session.role === "executive");

  let turns: Awaited<ReturnType<typeof listRecentAiTurns>>["turns"] = [];
  let turnsError: string | null = null;
  if (session.signedIn) {
    const result = await listRecentAiTurns(canSeeUsage ? 20 : 8);
    turns = result.turns;
    turnsError = result.error ?? null;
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
      canSeeUsage={Boolean(session.signedIn)}
    />
  );
}
