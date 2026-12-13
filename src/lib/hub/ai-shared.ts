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

/** anyplan.me 허브·회사 업무 밖 요청 거절 안내 */
export const AI_BUSINESS_SCOPE_REFUSAL =
  "이 AI 비서는 anyplan.me 멤버 허브·(주)에니플랜 업무에만 쓸 수 있습니다. 공지·일정·문서·프로젝트·현장·영상·미디어·렌탈 등 회사 업무로 다시 물어 주세요. 일반 잡담·무관한 주제는 답하지 않습니다.";

/**
 * 허브·회사 업무 관련 요청인지 粗검(서버 가드).
 * 확실하지 않으면 통과시키고, 시스템 프롬프트가 최종 거절합니다.
 */
export function assessHubBusinessScope(
  task: AiTask,
  message: string,
): { ok: true } | { ok: false; error: string } {
  const text = message.trim();
  if (!text) {
    return { ok: false, error: "질문을 입력해 주세요." };
  }

  const offTopic =
    /^(?:안녕|안녕하세요|하이|헬로|ㅎㅇ|hello|hi)\s*[!.]?$/i.test(text) ||
    /(농담|웃긴\s*이야기|레시피|요리법|연애\s*상담|로또|운세|점성술|숙제\s*대신|시험\s*답|게임\s*추천|애니\s*추천|소설\s*써|시\s*써|chat\s*gpt\s*처럼|일반\s*잡담)/i.test(
      text,
    ) ||
    /\b(tell me a joke|write (me )?a poem|what('?s| is) the weather)\b/i.test(
      text,
    );

  if (offTopic) {
    return { ok: false, error: AI_BUSINESS_SCOPE_REFUSAL };
  }

  // 업무 모드(공지·일정·요약)는 버튼 목적이 허브 업무 — 강한 무관만 위에서 차단
  if (task !== "chat") {
    return { ok: true };
  }

  const onTopic =
    /(공지|일정|업무|프로젝트|문서|회의|회의실|현장|행사|리허설|렌탈|영상|미디어|사진|파트너|멤버|허브|에니플랜|anyplan|촬영|조명|음향|led|시뮬|메시지|초대|역할|공개\s*범위|설치|무대)/i.test(
      text,
    );

  if (!onTopic) {
    return { ok: false, error: AI_BUSINESS_SCOPE_REFUSAL };
  }

  return { ok: true };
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
