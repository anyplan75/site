/**
 * AI 비서·에이전트 타입·라벨 (서버/클라 공용).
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
  chat: "허브 질문",
  draft_notice: "공지 초안",
  schedule: "일정 제안",
  summary: "진행 요약",
};

export function isAiTask(value: string): value is AiTask {
  return (AI_TASKS as readonly string[]).includes(value);
}

/** 내부(Qwen) / 외부(클라우드 API) / 자동(업무 정책) */
export const AI_LANES = ["auto", "internal", "external"] as const;
export type AiLane = (typeof AI_LANES)[number];

export const AI_LANE_LABEL: Record<AiLane, string> = {
  auto: "자동(업무 기본)",
  internal: "내부 · Qwen",
  external: "외부 · 클라우드 API",
};

export function isAiLane(value: string): value is AiLane {
  return (AI_LANES as readonly string[]).includes(value);
}

/**
 * 업무 범위 가드·거절 문구는 `@/lib/hub/ai-scope.server` (server-only).
 * 시스템 프롬프트는 `@/lib/hub/ai-prompts.server`.
 */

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

export type AiScheduleCandidate = {
  title: string;
  whenLabel: string;
  place: string;
  body: string;
  kind: "schedule" | "task";
};

export type AiChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  provider: string;
  model: string;
  createdAt: string;
};

export type AiThreadSummary = {
  id: string;
  title: string;
  task: AiTask;
  updatedAt: string;
  createdAt: string;
};

export type AiAskResult = {
  ok: boolean;
  reply?: string;
  provider?: string;
  model?: string;
  error?: string;
  noticeDraftHref?: string;
  threadId?: string;
  scheduleCandidates?: AiScheduleCandidate[];
  /** 에이전트가 도구를 몇 번 썼는지(표시용) */
  toolSteps?: number;
  lane?: AiLane;
};

/** 내부 Qwen + 외부 클라우드 API만. API 없는 외부 툴은 없음. */
export type AiProviderId = "qwen" | "anthropic" | "openai" | "google";

export const AI_EXTERNAL_PROVIDERS: AiProviderId[] = [
  "anthropic",
  "openai",
  "google",
];

export type AiProviderAvailability = {
  id: AiProviderId;
  label: string;
  configured: boolean;
  /** internal = 맥미니 Qwen, external = 클라우드 API */
  lane: "internal" | "external";
};

/** 모델명이 Qwen인지 (내부 전용 가드) */
export function isQwenModelName(model: string): boolean {
  const m = model.trim().toLowerCase();
  return m.startsWith("qwen");
}

/** AI 일정 제안 JSON 블록 파서 */
export function extractScheduleCandidates(
  reply: string,
): AiScheduleCandidate[] {
  const block =
    reply.match(/===SCHEDULE_JSON===\s*([\s\S]*?)\s*===END===/) ||
    reply.match(/```json\s*([\s\S]*?)```/i);
  if (!block?.[1]) return [];

  try {
    const raw = JSON.parse(block[1].trim()) as unknown;
    const list = Array.isArray(raw) ? raw : [];
    const out: AiScheduleCandidate[] = [];
    for (const item of list) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      const title = String(row.title ?? "").trim();
      if (!title) continue;
      const kindRaw = String(row.kind ?? "schedule").trim();
      const kind =
        kindRaw === "task" || kindRaw === "업무" ? "task" : "schedule";
      out.push({
        title: title.slice(0, 200),
        whenLabel: String(row.whenLabel ?? row.when ?? "").trim().slice(0, 120),
        place: String(row.place ?? "").trim().slice(0, 200),
        body: String(row.body ?? row.description ?? "")
          .trim()
          .slice(0, 2000),
        kind,
      });
      if (out.length >= 8) break;
    }
    return out;
  } catch {
    return [];
  }
}

/** UI 표시용 — JSON·도구 블록 제거한 본문 */
export function stripScheduleJsonBlock(reply: string): string {
  return reply
    .replace(/===SCHEDULE_JSON===[\s\S]*?===END===/g, "")
    .replace(/===TOOL_CALL===[\s\S]*?===END===/g, "")
    .replace(/```json[\s\S]*?```/gi, "")
    .trim();
}
