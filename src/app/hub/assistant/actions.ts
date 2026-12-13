"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  askHubAssistant,
  deleteAiThread,
  registerAiScheduleItem,
} from "@/lib/hub/ai-assistant";
import {
  isAiLane,
  isAiTask,
  type AiAskResult,
  type AiProviderId,
  type AiScheduleCandidate,
} from "@/lib/hub/ai-shared";

export type AssistantFormState = AiAskResult;

function parsePreferred(raw: string): AiProviderId | null {
  const v = raw.trim();
  if (
    v === "qwen" ||
    v === "anthropic" ||
    v === "openai" ||
    v === "google"
  ) {
    return v;
  }
  return null;
}

export async function askHubAssistantAction(
  _prev: AssistantFormState,
  formData: FormData,
): Promise<AssistantFormState> {
  const taskRaw = String(formData.get("task") ?? "chat").trim();
  const message = String(formData.get("message") ?? "");
  const threadId = String(formData.get("threadId") ?? "").trim() || null;
  const laneRaw = String(formData.get("lane") ?? "auto").trim();
  const preferredRaw = String(formData.get("preferredProvider") ?? "").trim();

  if (!isAiTask(taskRaw)) {
    return { ok: false, error: "올바른 작업 종류를 선택해 주세요." };
  }

  const result = await askHubAssistant({
    task: taskRaw,
    message,
    threadId,
    lane: isAiLane(laneRaw) ? laneRaw : "auto",
    preferredProvider: parsePreferred(preferredRaw),
  });
  if (result.ok && result.threadId) {
    revalidatePath("/hub/assistant");
    revalidatePath(`/hub/assistant?thread=${result.threadId}`);
  }
  return result;
}

export async function deleteAiThreadAction(
  formData: FormData,
): Promise<void> {
  const threadId = String(formData.get("threadId") ?? "").trim();
  if (!threadId) return;
  await deleteAiThread(threadId);
  revalidatePath("/hub/assistant");
  redirect("/hub/assistant");
}

function collectMulti(formData: FormData, key: string): string[] {
  return formData
    .getAll(key)
    .map((v) => String(v).trim())
    .filter(Boolean);
}

export async function registerAiScheduleAction(
  _prev: { ok?: boolean; error?: string; id?: string },
  formData: FormData,
): Promise<{ ok?: boolean; error?: string; id?: string }> {
  const candidate: AiScheduleCandidate = {
    title: String(formData.get("title") ?? ""),
    whenLabel: String(formData.get("whenLabel") ?? ""),
    place: String(formData.get("place") ?? ""),
    body: String(formData.get("body") ?? ""),
    kind:
      String(formData.get("kind") ?? "schedule") === "task"
        ? "task"
        : "schedule",
  };

  const projectId = String(formData.get("projectId") ?? "").trim() || null;
  const result = await registerAiScheduleItem(candidate, {
    profileIds: collectMulti(formData, "profileIds"),
    projectGroupIds: collectMulti(formData, "projectGroupIds"),
    projectId,
  });
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  revalidatePath("/hub/schedule");
  revalidatePath("/hub/assistant");
  if (projectId) {
    revalidatePath(`/hub/projects/${projectId}`);
  }
  return { ok: true, id: result.id };
}
