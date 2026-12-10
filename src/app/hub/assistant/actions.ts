"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  askHubAssistant,
  deleteAiThread,
  registerAiScheduleItem,
} from "@/lib/hub/ai-assistant";
import {
  isAiTask,
  type AiAskResult,
  type AiScheduleCandidate,
} from "@/lib/hub/ai-shared";

export type AssistantFormState = AiAskResult;

export async function askHubAssistantAction(
  _prev: AssistantFormState,
  formData: FormData,
): Promise<AssistantFormState> {
  const taskRaw = String(formData.get("task") ?? "chat").trim();
  const message = String(formData.get("message") ?? "");
  const threadId = String(formData.get("threadId") ?? "").trim() || null;

  if (!isAiTask(taskRaw)) {
    return { ok: false, error: "올바른 작업 종류를 선택해 주세요." };
  }

  const result = await askHubAssistant({
    task: taskRaw,
    message,
    threadId,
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

  const result = await registerAiScheduleItem(candidate);
  if (!result.ok) {
    return { ok: false, error: result.error };
  }
  revalidatePath("/hub/schedule");
  revalidatePath("/hub/assistant");
  return { ok: true, id: result.id };
}
