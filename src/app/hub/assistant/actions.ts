"use server";

import { revalidatePath } from "next/cache";
import { askHubAssistant } from "@/lib/hub/ai-assistant";
import { isAiTask, type AiAskResult } from "@/lib/hub/ai-shared";

export type AssistantFormState = AiAskResult;

export async function askHubAssistantAction(
  _prev: AssistantFormState,
  formData: FormData,
): Promise<AssistantFormState> {
  const taskRaw = String(formData.get("task") ?? "chat").trim();
  const message = String(formData.get("message") ?? "");

  if (!isAiTask(taskRaw)) {
    return { ok: false, error: "올바른 작업 종류를 선택해 주세요." };
  }

  const result = await askHubAssistant({ task: taskRaw, message });
  if (result.ok) {
    revalidatePath("/hub/assistant");
  }
  return result;
}
