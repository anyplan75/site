import { unstable_rethrow } from "next/navigation";
import {
  createAuthedSupabaseClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getHubAuthSession } from "@/lib/hub/profile";
import { buildHubAiContext } from "@/lib/hub/ai-context";
import {
  AI_SECRET_NAMES,
  isAnyAiProviderConfigured,
  listAiProviders,
} from "@/lib/hub/ai-env";
import { runHubAgent } from "@/lib/hub/ai-agent";
import { createShareItem } from "@/lib/hub/visibility";
import { canEditProject } from "@/lib/hub/roles";
import {
  parseNoticeAudienceHint,
  type NoticeAudience,
} from "@/lib/hub/notice-shared";
import {
  extractScheduleCandidates,
  isAiLane,
  isAiTask,
  stripScheduleJsonBlock,
  type AiAskResult,
  type AiChatMessage,
  type AiLane,
  type AiProviderId,
  type AiScheduleCandidate,
  type AiTask,
  type AiThreadSummary,
  type AiTurnRecord,
} from "@/lib/hub/ai-shared";
import {
  AI_BUSINESS_SCOPE_REFUSAL,
  assessHubBusinessScope,
} from "@/lib/hub/ai-scope.server";
import {
  HUB_AI_SYSTEM_BASE,
  hubAiTaskInstruction,
} from "@/lib/hub/ai-prompts.server";

export type {
  AiAskResult,
  AiChatMessage,
  AiLane,
  AiScheduleCandidate,
  AiTask,
  AiThreadSummary,
  AiTurnRecord,
} from "@/lib/hub/ai-shared";
export {
  AI_LANE_LABEL,
  AI_LANES,
  AI_TASK_LABEL,
  AI_TASKS,
  extractScheduleCandidates,
  isAiLane,
  isAiTask,
  stripScheduleJsonBlock,
} from "@/lib/hub/ai-shared";
export {
  AI_BUSINESS_SCOPE_REFUSAL,
  assessHubBusinessScope,
} from "@/lib/hub/ai-scope.server";

function extractNoticeDraft(reply: string): {
  title: string;
  body: string;
  audience: NoticeAudience | null;
} | null {
  const titleMatch =
    reply.match(/제목\s*[:：]\s*(.+)/) ||
    reply.match(/^#\s+(.+)$/m);
  const bodyMatch =
    reply.match(/본문\s*[:：]\s*([\s\S]+?)(?:\n\s*(?:권장|공개)|$)/) ||
    reply.match(/본문\s*[:：]\s*([\s\S]+)/);
  const audienceMatch =
    reply.match(/권장\s*공개\s*(?:범위|대상)\s*[:：]\s*([^\n]+)/i) ||
    reply.match(/공개\s*(?:범위|대상)\s*[:：]\s*([^\n]+)/i);

  const title = titleMatch?.[1]?.trim().split("\n")[0]?.slice(0, 120) ?? "";
  let body = bodyMatch?.[1]?.trim() ?? "";
  if (!title && !body) return null;
  if (!body) body = stripScheduleJsonBlock(reply).slice(0, 2000);
  const audience = parseNoticeAudienceHint(audienceMatch?.[1] ?? "");
  return { title: title || "공지 초안", body, audience };
}

function titleFromMessage(message: string, task: AiTask): string {
  const base = message.replace(/\s+/g, " ").trim().slice(0, 40);
  if (base) return base;
  return task === "schedule"
    ? "일정 제안"
    : task === "draft_notice"
      ? "공지 초안"
      : task === "summary"
        ? "진행 요약"
        : "새 대화";
}

async function createBearerClient() {
  const cookieClient = await createServerSupabaseClient();
  const { data, error } = await cookieClient.auth.getSession();
  const token = data.session?.access_token;
  if (!token) {
    throw new Error(
      error?.message ||
        "로그인 세션 토큰이 없습니다. 다시 로그인해 주세요.",
    );
  }
  return createAuthedSupabaseClient(token);
}

async function logAiTurn(input: {
  userId: string;
  task: AiTask;
  provider: string;
  model: string;
  promptChars: number;
  completionChars: number;
  inputTokens: number | null;
  outputTokens: number | null;
  ok: boolean;
  error: string;
  threadId?: string | null;
}) {
  if (!isSupabaseConfigured()) return;
  try {
    const supabase = await createBearerClient();
    await supabase.from("hub_ai_turns").insert({
      user_id: input.userId,
      task: input.task,
      provider: input.provider,
      model: input.model,
      prompt_chars: input.promptChars,
      completion_chars: input.completionChars,
      input_tokens: input.inputTokens,
      output_tokens: input.outputTokens,
      ok: input.ok,
      error: input.error.slice(0, 500),
      thread_id: input.threadId || null,
    });
  } catch {
    /* 사용량 로그 실패는 본 기능 차단하지 않음 */
  }
}

export function getAiAssistantStatus(): {
  configured: boolean;
  providers: ReturnType<typeof listAiProviders>;
  hint: string;
} {
  const providers = listAiProviders();
  const configured = isAnyAiProviderConfigured();
  const internalOk = providers.some((p) => p.id === "qwen" && p.configured);
  const externalOk = providers.some(
    (p) => p.lane === "external" && p.configured,
  );
  let hint: string;
  if (!configured) {
    hint = `AI가 없습니다. 외부: API 키(${AI_SECRET_NAMES.slice(0, 3).join(" / ")}) · 내부: HUB_LOCAL_AI_MODEL=qwen… (값 채팅 금지)`;
  } else if (internalOk && externalOk) {
    hint =
      "내부(Qwen)·외부(클라우드 API)를 고르거나 자동(업무 기본)을 쓸 수 있습니다. 에이전트가 허브 도구로 다단계 조회합니다.";
  } else if (internalOk) {
    hint =
      "내부 Qwen만 설정됨. 외부 API 키를 추가하면 클라우드 모델도 고를 수 있습니다.";
  } else {
    hint =
      "외부 클라우드 API만 설정됨. 맥미니 Ollama에 Qwen을 pull하고 HUB_LOCAL_AI_MODEL을 넣으면 내부 에이전트를 쓸 수 있습니다.";
  }
  return { configured, providers, hint };
}

export async function listAiThreads(limit = 20): Promise<{
  threads: AiThreadSummary[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { threads: [], error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId) {
    return { threads: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_ai_threads")
      .select("id, title, task, updated_at, created_at")
      .eq("user_id", session.userId)
      .order("updated_at", { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 40));

    if (error) {
      return {
        threads: [],
        error:
          error.code === "42P01" || error.message.includes("schema cache")
            ? "AI 대화 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요."
            : error.message,
      };
    }

    const threads: AiThreadSummary[] = [];
    for (const row of data ?? []) {
      const r = row as {
        id: string;
        title: string;
        task: string;
        updated_at: string;
        created_at: string;
      };
      if (!isAiTask(r.task)) continue;
      threads.push({
        id: r.id,
        title: r.title,
        task: r.task,
        updatedAt: r.updated_at,
        createdAt: r.created_at,
      });
    }
    return { threads };
  } catch (err) {
    unstable_rethrow(err);
    return {
      threads: [],
      error: err instanceof Error ? err.message : "대화 목록을 불러오지 못했습니다.",
    };
  }
}

export async function getAiThread(threadId: string): Promise<{
  thread: AiThreadSummary | null;
  messages: AiChatMessage[];
  error?: string;
}> {
  if (!threadId) {
    return { thread: null, messages: [], error: "대화 ID가 없습니다." };
  }
  if (!isSupabaseConfigured()) {
    return { thread: null, messages: [], error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { thread: null, messages: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data: th, error: thError } = await supabase
      .from("hub_ai_threads")
      .select("id, title, task, updated_at, created_at")
      .eq("id", threadId)
      .maybeSingle();

    if (thError) {
      return { thread: null, messages: [], error: thError.message };
    }
    if (!th) {
      return { thread: null, messages: [], error: "대화를 찾을 수 없습니다." };
    }

    const t = th as {
      id: string;
      title: string;
      task: string;
      updated_at: string;
      created_at: string;
    };
    if (!isAiTask(t.task)) {
      return { thread: null, messages: [], error: "대화 종류가 올바르지 않습니다." };
    }

    const { data: msgs, error: msgError } = await supabase
      .from("hub_ai_messages")
      .select("id, role, content, provider, model, created_at")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true })
      .limit(80);

    if (msgError) {
      return {
        thread: {
          id: t.id,
          title: t.title,
          task: t.task,
          updatedAt: t.updated_at,
          createdAt: t.created_at,
        },
        messages: [],
        error: msgError.message,
      };
    }

    const messages: AiChatMessage[] = [];
    for (const row of msgs ?? []) {
      const m = row as {
        id: string;
        role: string;
        content: string;
        provider: string | null;
        model: string | null;
        created_at: string;
      };
      if (m.role !== "user" && m.role !== "assistant") continue;
      messages.push({
        id: m.id,
        role: m.role,
        content: m.content,
        provider: m.provider ?? "",
        model: m.model ?? "",
        createdAt: m.created_at,
      });
    }

    return {
      thread: {
        id: t.id,
        title: t.title,
        task: t.task,
        updatedAt: t.updated_at,
        createdAt: t.created_at,
      },
      messages,
    };
  } catch (err) {
    unstable_rethrow(err);
    return {
      thread: null,
      messages: [],
      error: err instanceof Error ? err.message : "대화를 불러오지 못했습니다.",
    };
  }
}

export async function deleteAiThread(
  threadId: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!threadId) return { ok: false, error: "대화 ID가 없습니다." };
  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }
  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { error } = await supabase
      .from("hub_ai_threads")
      .delete()
      .eq("id", threadId);
    if (error) return { ok: false, error: error.message };
    return { ok: true };
  } catch (err) {
    unstable_rethrow(err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : "삭제에 실패했습니다.",
    };
  }
}

function parsePreferredProvider(
  raw: string | null | undefined,
): AiProviderId | null {
  const v = (raw ?? "").trim();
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

/** 멤버 세션으로 AI 에이전트에 질문합니다. threadId가 있으면 이력을 이어 갑니다. */
export async function askHubAssistant(input: {
  task: AiTask;
  message: string;
  threadId?: string | null;
  lane?: AiLane | string | null;
  preferredProvider?: AiProviderId | string | null;
}): Promise<AiAskResult> {
  const message = input.message.trim();
  if (!message) {
    return { ok: false, error: "질문을 입력해 주세요." };
  }
  if (message.length > 4000) {
    return { ok: false, error: "질문은 4000자 이하로 적어 주세요." };
  }
  if (!isAiTask(input.task)) {
    return { ok: false, error: "올바른 작업 종류를 선택해 주세요." };
  }

  const laneRaw = String(input.lane ?? "auto").trim();
  const lane: AiLane = isAiLane(laneRaw) ? laneRaw : "auto";
  const preferredProvider = parsePreferredProvider(
    input.preferredProvider == null
      ? null
      : String(input.preferredProvider),
  );

  const scope = assessHubBusinessScope(input.task, message);
  if (!scope.ok) {
    return { ok: false, error: scope.error || AI_BUSINESS_SCOPE_REFUSAL };
  }

  if (!isSupabaseConfigured()) {
    return { ok: false, error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId) {
    return { ok: false, error: "로그인이 필요합니다." };
  }

  if (!isAnyAiProviderConfigured()) {
    return {
      ok: false,
      error: getAiAssistantStatus().hint,
    };
  }

  const promptChars = message.length;
  let threadId = (input.threadId ?? "").trim() || null;

  try {
    const supabase = await createBearerClient();

    // 스레드 확보
    if (threadId) {
      const { data: existing } = await supabase
        .from("hub_ai_threads")
        .select("id, task")
        .eq("id", threadId)
        .maybeSingle();
      if (!existing) {
        return { ok: false, error: "대화를 찾을 수 없습니다." };
      }
    } else {
      const { data: created, error: createError } = await supabase
        .from("hub_ai_threads")
        .insert({
          user_id: session.userId,
          title: titleFromMessage(message, input.task),
          task: input.task,
        })
        .select("id")
        .maybeSingle();
      if (createError || !created?.id) {
        return {
          ok: false,
          error:
            createError?.code === "42P01"
              ? "AI 대화 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요."
              : createError?.message || "대화를 시작하지 못했습니다.",
        };
      }
      threadId = created.id as string;
    }

    // 이전 메시지 (컨텍스트)
    const { data: prior } = await supabase
      .from("hub_ai_messages")
      .select("role, content")
      .eq("thread_id", threadId)
      .order("created_at", { ascending: true })
      .limit(20);

    const history = (prior ?? [])
      .map((row) => {
        const r = row as { role: string; content: string };
        if (r.role !== "user" && r.role !== "assistant") return null;
        return { role: r.role as "user" | "assistant", content: r.content };
      })
      .filter((m): m is { role: "user" | "assistant"; content: string } => m !== null);

    await supabase.from("hub_ai_messages").insert({
      thread_id: threadId,
      role: "user",
      content: message,
    });

    const context = await buildHubAiContext(session.role ?? "staff");
    const result = await runHubAgent({
      task: input.task,
      system: `${HUB_AI_SYSTEM_BASE}\n\n${hubAiTaskInstruction(input.task)}\n\n[허브 컨텍스트]\n${context}`,
      history,
      userMessage: message,
      options: { lane, preferredProvider },
    });

    await supabase.from("hub_ai_messages").insert({
      thread_id: threadId,
      role: "assistant",
      content: result.text,
      provider: result.provider,
      model: result.model,
    });

    // 첫 질문이면 제목 유지, task 갱신
    await supabase
      .from("hub_ai_threads")
      .update({ task: input.task })
      .eq("id", threadId);

    await logAiTurn({
      userId: session.userId,
      task: input.task,
      provider: result.provider,
      model: result.model,
      promptChars,
      completionChars: result.text.length,
      inputTokens: result.inputTokens,
      outputTokens: result.outputTokens,
      ok: true,
      error: "",
      threadId,
    });

    let noticeDraftHref: string | undefined;
    if (input.task === "draft_notice" && session.role === "admin") {
      const draft = extractNoticeDraft(result.text);
      if (draft) {
        const params = new URLSearchParams();
        params.set("title", draft.title);
        params.set("body", draft.body.slice(0, 1800));
        if (draft.audience) {
          params.set("audience", draft.audience);
        }
        noticeDraftHref = `/hub/notices/new?${params.toString()}`;
      }
    }

    const scheduleCandidates = extractScheduleCandidates(result.text);

    return {
      ok: true,
      reply: result.text,
      provider: result.provider,
      model: result.model,
      noticeDraftHref,
      threadId,
      scheduleCandidates:
        scheduleCandidates.length > 0 ? scheduleCandidates : undefined,
      toolSteps: result.toolSteps,
      lane,
    };
  } catch (err) {
    unstable_rethrow(err);
    const error = err instanceof Error ? err.message : "알 수 없는 오류";
    await logAiTurn({
      userId: session.userId,
      task: input.task,
      provider: "",
      model: "",
      promptChars,
      completionChars: 0,
      inputTokens: null,
      outputTokens: null,
      ok: false,
      error,
      threadId,
    });
    return { ok: false, error, threadId: threadId ?? undefined, lane };
  }
}

/** AI가 제안한 일정·업무 1건을 허브 일정에 등록 (공개 대상·프로젝트 선택). */
export async function registerAiScheduleItem(
  candidate: AiScheduleCandidate,
  options?: {
    profileIds?: string[];
    projectGroupIds?: string[];
    projectId?: string | null;
  },
): Promise<{ ok: boolean; id?: string; error?: string }> {
  const session = await getHubAuthSession();
  if (!session.signedIn || !session.userId || !session.role) {
    return { ok: false, error: "로그인이 필요합니다." };
  }
  if (!canEditProject(session.role)) {
    return {
      ok: false,
      error: "관리자·임원만 일정을 바로 등록할 수 있습니다.",
    };
  }

  const profileIds = (options?.profileIds ?? [])
    .map((id) => id.trim())
    .filter(Boolean);
  const projectGroupIds = (options?.projectGroupIds ?? [])
    .map((id) => id.trim())
    .filter(Boolean);
  const projectId = (options?.projectId ?? "").trim() || null;

  // 대상을 비우면 본인만 (안전한 기본값)
  const resolvedProfiles =
    profileIds.length > 0 || projectGroupIds.length > 0
      ? profileIds
      : [session.userId];

  return createShareItem({
    kind: candidate.kind,
    title: candidate.title,
    body: candidate.body,
    whenLabel: candidate.whenLabel,
    place: candidate.place,
    status: "예정",
    projectId,
    profileIds: resolvedProfiles,
    projectGroupIds,
  });
}

export async function listRecentAiTurns(limit = 20): Promise<{
  turns: AiTurnRecord[];
  error?: string;
}> {
  if (!isSupabaseConfigured()) {
    return { turns: [], error: "Auth가 설정되지 않았습니다." };
  }

  const session = await getHubAuthSession();
  if (!session.signedIn) {
    return { turns: [], error: "로그인이 필요합니다." };
  }

  try {
    const supabase = await createBearerClient();
    const { data, error } = await supabase
      .from("hub_ai_turns")
      .select(
        "id, task, provider, model, prompt_chars, completion_chars, input_tokens, output_tokens, ok, error, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(Math.min(Math.max(limit, 1), 50));

    if (error) {
      return {
        turns: [],
        error:
          error.code === "42P01" || error.message.includes("schema cache")
            ? "AI 사용량 테이블이 없습니다. npm run db:push 로 마이그레이션을 적용했는지 확인해 주세요."
            : error.message,
      };
    }

    const turns: AiTurnRecord[] = (data ?? [])
      .map((row) => {
        const task = String((row as { task: string }).task);
        if (!isAiTask(task)) return null;
        return {
          id: (row as { id: string }).id,
          task,
          provider: String((row as { provider: string }).provider ?? ""),
          model: String((row as { model: string }).model ?? ""),
          promptChars: Number((row as { prompt_chars: number }).prompt_chars ?? 0),
          completionChars: Number(
            (row as { completion_chars: number }).completion_chars ?? 0,
          ),
          inputTokens:
            (row as { input_tokens: number | null }).input_tokens ?? null,
          outputTokens:
            (row as { output_tokens: number | null }).output_tokens ?? null,
          ok: Boolean((row as { ok: boolean }).ok),
          error: String((row as { error: string }).error ?? ""),
          createdAt: String((row as { created_at: string }).created_at),
        };
      })
      .filter((t): t is AiTurnRecord => t !== null);

    return { turns };
  } catch (err) {
    unstable_rethrow(err);
    const message = err instanceof Error ? err.message : "알 수 없는 오류";
    return { turns: [], error: message };
  }
}
