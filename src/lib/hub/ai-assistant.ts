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
import { completeWithBestProvider } from "@/lib/hub/ai-providers";
import {
  isAiTask,
  type AiAskResult,
  type AiTask,
  type AiTurnRecord,
} from "@/lib/hub/ai-shared";

export type { AiAskResult, AiTask, AiTurnRecord } from "@/lib/hub/ai-shared";
export {
  AI_TASK_LABEL,
  AI_TASKS,
  isAiTask,
} from "@/lib/hub/ai-shared";

const SYSTEM_BASE = `당신은 (주)에니플랜 멤버 허브의 한국어 AI 비서입니다.
- 허브 자료에 없는 사실·일정·인원을 지어내지 마세요.
- 짧고 명확한 한국어로 답하세요.
- 공지 초안은 제목/본문/권장 공개대상을 구분하세요.
- 일정 제안은 YYYY-MM-DD 형식과 장소·참석 힌트를 포함하세요.
- 파트너 역할에는 사내 전용 정보를 새로 만들어 내지 마세요.
- 비밀키·비밀번호·개인 연락처를 요청하거나 출력하지 마세요.`;

function taskInstruction(task: AiTask): string {
  switch (task) {
    case "draft_notice":
      return "요청을 바탕으로 멤버 허브 공지 초안을 작성하세요. 형식: 제목 / 본문 / 권장 공개범위(전체·사내·파트너).";
    case "schedule":
      return "요청과 기존 일정을 보고 일정·업무 후보를 제안하세요. 각 항목에 제목, YYYY-MM-DD(또는 기간), 장소, 한 줄 설명을 넣으세요.";
    case "summary":
      return "최근 공지·일정·문서·프로젝트를 바탕으로 지금 진행 상황을 짧게 요약하고, 다음에 챙길 일을 3개 이내로 제안하세요.";
    case "chat":
      return "멤버의 질문에 허브 맥락을 참고해 답하세요.";
  }
}

function extractNoticeDraft(reply: string): { title: string; body: string } | null {
  const titleMatch =
    reply.match(/제목\s*[:：]\s*(.+)/) ||
    reply.match(/^#\s+(.+)$/m);
  const bodyMatch =
    reply.match(/본문\s*[:：]\s*([\s\S]+?)(?:\n\s*(?:권장|공개)|$)/) ||
    reply.match(/본문\s*[:：]\s*([\s\S]+)/);

  const title = titleMatch?.[1]?.trim().split("\n")[0]?.slice(0, 120) ?? "";
  let body = bodyMatch?.[1]?.trim() ?? "";
  if (!title && !body) return null;
  if (!body) body = reply.trim().slice(0, 2000);
  return { title: title || "공지 초안", body };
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
  return {
    configured,
    providers,
    hint: configured
      ? "등록된 AI 키로 업무별 모델을 고릅니다."
      : `AI 키가 없습니다. Vercel에 ${AI_SECRET_NAMES.join(" / ")} 중 하나 이상을 등록하세요. (값 채팅 금지)`,
  };
}

/** 멤버 세션으로 AI 비서에 질문합니다. */
export async function askHubAssistant(input: {
  task: AiTask;
  message: string;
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
  try {
    const context = await buildHubAiContext(session.role ?? "staff");
    const result = await completeWithBestProvider(input.task, [
      {
        role: "system",
        content: `${SYSTEM_BASE}\n\n${taskInstruction(input.task)}\n\n[허브 컨텍스트]\n${context}`,
      },
      { role: "user", content: message },
    ]);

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
    });

    let noticeDraftHref: string | undefined;
    if (input.task === "draft_notice" && session.role === "admin") {
      const draft = extractNoticeDraft(result.text);
      if (draft) {
        const params = new URLSearchParams();
        params.set("title", draft.title);
        params.set("body", draft.body.slice(0, 1800));
        noticeDraftHref = `/hub/notices/new?${params.toString()}`;
      }
    }

    return {
      ok: true,
      reply: result.text,
      provider: result.provider,
      model: result.model,
      noticeDraftHref,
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
    });
    return { ok: false, error };
  }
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
