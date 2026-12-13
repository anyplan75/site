/**
 * 허브 에이전트 루프 — 도구 호출·다단계 조회 후 최종 답.
 * 문답 한 방에 그치지 않고, 필요 시 공지·일정·문서·프로젝트를 추가 조회합니다.
 */

import {
  completeWithBestProvider,
  type AiCompletionResult,
  type ChatMessage,
  type CompleteOptions,
} from "@/lib/hub/ai-providers";
import type { AiTask } from "@/lib/hub/ai-shared";
import {
  extractToolCall,
  HUB_AGENT_TOOLS_PROMPT,
  runHubAgentTool,
} from "@/lib/hub/ai-tools";

const MAX_TOOL_STEPS = 4;

export type AgentRunResult = AiCompletionResult & {
  toolSteps: number;
};

/**
 * 도구 루프를 돌며 답변을 만듭니다.
 * 모델이 TOOL_CALL을내면 실행하고 결과를 user 메시지로 이어 붙입니다.
 */
export async function runHubAgent(input: {
  task: AiTask;
  system: string;
  history: { role: "user" | "assistant"; content: string }[];
  userMessage: string;
  options?: CompleteOptions;
}): Promise<AgentRunResult> {
  const messages: ChatMessage[] = [
    {
      role: "system",
      content: `${input.system}\n\n${HUB_AGENT_TOOLS_PROMPT}`,
    },
    ...input.history.map((m) => ({
      role: m.role as "user" | "assistant",
      content: m.content,
    })),
    { role: "user", content: input.userMessage },
  ];

  let toolSteps = 0;
  let last: AiCompletionResult | null = null;

  for (let step = 0; step <= MAX_TOOL_STEPS; step++) {
    last = await completeWithBestProvider(
      input.task,
      messages,
      input.options,
    );

    const call = extractToolCall(last.text);
    if (!call || step === MAX_TOOL_STEPS) {
      return { ...last, toolSteps };
    }

    toolSteps += 1;
    const toolResult = await runHubAgentTool(call.name, call.arguments);

    messages.push({
      role: "assistant",
      content: last.text,
    });
    messages.push({
      role: "user",
      content: `[도구 결과 · ${call.name}]\n${toolResult}\n\n위 결과를 반영해 답하거나, 필요하면 다른 도구를 한 번 더 호출하세요. 최종 답에는 TOOL_CALL을 넣지 마세요.`,
    });
  }

  // 이론상 도달하지 않음
  if (!last) {
    throw new Error("에이전트 응답이 비어 있습니다.");
  }
  return { ...last, toolSteps };
}
