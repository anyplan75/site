/**
 * AI 비서 타입·라벨 (서버/클라 공용).
 * next/headers·Supabase 서버 클라이언트를 여기서 import 하지 마세요.
 */

export const AI_TASKS = [
  "chat",
  "draft_notice",
  "schedule",
  "summary",
] as const;

export type AiTask = (typeof AI_TASKS)[number];

export const AI_TASK_LABEL: Record<AiTask, string> = {
  chat: "자유 질문",
  draft_notice: "공지 초안",
  schedule: "일정 제안",
  summary: "진행 요약",
};

export function isAiTask(value: string): value is AiTask {
  return (AI_TASKS as readonly string[]).includes(value);
}

export type AiTurnRecord = {
  id: string;
  task: AiTask;
  provider: string;
  model: string;
  promptChars: number;
  completionChars: number;
  inputTokens: number | null;
  outputTokens: number | null;
  ok: boolean;
  error: string;
  createdAt: string;
};

export type AiAskResult = {
  ok: boolean;
  reply?: string;
  provider?: string;
  model?: string;
  error?: string;
  noticeDraftHref?: string;
};

export type AiProviderId = "anthropic" | "openai" | "google";

export type AiProviderAvailability = {
  id: AiProviderId;
  label: string;
  configured: boolean;
};
