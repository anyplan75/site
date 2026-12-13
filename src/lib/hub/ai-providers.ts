/**
 * AI 제공자 호출 (fetch만 사용 — 추가 SDK 없음).
 * 내부: Qwen(Ollama OpenAI 호환)만.
 * 외부: API 키 있는 Anthropic / OpenAI / Gemini만.
 */

import {
  getAnthropicApiKey,
  getGoogleGenerativeAiApiKey,
  getLocalQwenConfig,
  getOpenAiApiKey,
  isLocalQwenConfigured,
  type AiProviderId,
} from "@/lib/hub/ai-env";
import {
  isQwenModelName,
  type AiLane,
  type AiTask,
} from "@/lib/hub/ai-shared";

export type { AiTask } from "@/lib/hub/ai-shared";

export type AiCompletionResult = {
  text: string;
  provider: AiProviderId;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

export type ChatMessage = {
  role: "system" | "user" | "assistant";
  content: string;
};

/** 업무별 외부 우선순위 (preferences: 단일 고정 아님). 내부는 lane으로만. */
const TASK_EXTERNAL_ORDER: Record<AiTask, AiProviderId[]> = {
  draft_notice: ["anthropic", "openai", "google"],
  schedule: ["openai", "anthropic", "google"],
  summary: ["google", "openai", "anthropic"],
  chat: ["anthropic", "openai", "google"],
};

/** auto 레인: 업무별로 외부 우선, Qwen은 뒤에(로컬 가용 시) */
const TASK_AUTO_ORDER: Record<AiTask, AiProviderId[]> = {
  draft_notice: ["anthropic", "openai", "google", "qwen"],
  schedule: ["openai", "anthropic", "google", "qwen"],
  summary: ["google", "openai", "anthropic", "qwen"],
  chat: ["anthropic", "openai", "google", "qwen"],
};

const EXTERNAL_MODELS: Record<"anthropic" | "openai" | "google", string> = {
  anthropic: "claude-sonnet-4-5",
  openai: "gpt-4o-mini",
  google: "gemini-2.0-flash",
};

function providerConfigured(id: AiProviderId): boolean {
  switch (id) {
    case "qwen":
      return isLocalQwenConfigured();
    case "anthropic":
      return Boolean(getAnthropicApiKey());
    case "openai":
      return Boolean(getOpenAiApiKey());
    case "google":
      return Boolean(getGoogleGenerativeAiApiKey());
  }
}

export function resolveProviderOrder(
  task: AiTask,
  lane: AiLane = "auto",
  preferred?: AiProviderId | null,
): AiProviderId[] {
  let base: AiProviderId[];
  switch (lane) {
    case "internal":
      base = ["qwen"];
      break;
    case "external":
      base = [...TASK_EXTERNAL_ORDER[task]];
      break;
    default:
      base = [...TASK_AUTO_ORDER[task]];
  }

  if (preferred && providerConfigured(preferred)) {
    if (lane === "internal" && preferred !== "qwen") {
      // 내부 레인에서는 클라우드 선호 무시
    } else if (lane === "external" && preferred === "qwen") {
      // 외부 레인에서는 Qwen 무시
    } else {
      base = [preferred, ...base.filter((id) => id !== preferred)];
    }
  }

  return base.filter(providerConfigured);
}

async function callAnthropic(
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  const key = getAnthropicApiKey()!;
  const model = EXTERNAL_MODELS.anthropic;
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const rest = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-api-key": key,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model,
      max_tokens: 2048,
      system: system || undefined,
      messages: rest,
    }),
  });

  const raw = (await res.json()) as {
    content?: { type: string; text?: string }[];
    usage?: { input_tokens?: number; output_tokens?: number };
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(raw.error?.message || `Anthropic HTTP ${res.status}`);
  }

  const text = (raw.content ?? [])
    .filter((c) => c.type === "text" && c.text)
    .map((c) => c.text!)
    .join("\n")
    .trim();

  if (!text) throw new Error("Anthropic 응답이 비어 있습니다.");

  return {
    text,
    provider: "anthropic",
    model,
    inputTokens: raw.usage?.input_tokens ?? null,
    outputTokens: raw.usage?.output_tokens ?? null,
  };
}

async function callOpenAi(messages: ChatMessage[]): Promise<AiCompletionResult> {
  const key = getOpenAiApiKey()!;
  const model = EXTERNAL_MODELS.openai;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${key}`,
    },
    body: JSON.stringify({
      model,
      temperature: 0.4,
      messages,
    }),
  });

  const raw = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(raw.error?.message || `OpenAI HTTP ${res.status}`);
  }

  const text = raw.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("OpenAI 응답이 비어 있습니다.");

  return {
    text,
    provider: "openai",
    model,
    inputTokens: raw.usage?.prompt_tokens ?? null,
    outputTokens: raw.usage?.completion_tokens ?? null,
  };
}

async function callGoogle(messages: ChatMessage[]): Promise<AiCompletionResult> {
  const key = getGoogleGenerativeAiApiKey()!;
  const model = EXTERNAL_MODELS.google;
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }],
    }));

  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      systemInstruction: system ? { parts: [{ text: system }] } : undefined,
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 2048 },
    }),
  });

  const raw = (await res.json()) as {
    candidates?: { content?: { parts?: { text?: string }[] } }[];
    usageMetadata?: {
      promptTokenCount?: number;
      candidatesTokenCount?: number;
    };
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(raw.error?.message || `Gemini HTTP ${res.status}`);
  }

  const text =
    raw.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim() ?? "";

  if (!text) throw new Error("Gemini 응답이 비어 있습니다.");

  return {
    text,
    provider: "google",
    model,
    inputTokens: raw.usageMetadata?.promptTokenCount ?? null,
    outputTokens: raw.usageMetadata?.candidatesTokenCount ?? null,
  };
}

/** 내부 Qwen — Ollama 등 OpenAI 호환. 모델명 qwen* 만. */
async function callQwen(messages: ChatMessage[]): Promise<AiCompletionResult> {
  const cfg = getLocalQwenConfig();
  if (!cfg) {
    throw new Error(
      "내부 Qwen이 설정되지 않았습니다. .env.local에 HUB_LOCAL_AI_MODEL=qwen… 과(선택) HUB_LOCAL_AI_BASE_URL을 넣으세요.",
    );
  }
  if (!isQwenModelName(cfg.model)) {
    throw new Error("내부 에이전트는 Qwen 모델만 사용합니다.");
  }

  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (cfg.apiKey) {
    headers.authorization = `Bearer ${cfg.apiKey}`;
  }

  const res = await fetch(`${cfg.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: cfg.model,
      temperature: 0.4,
      messages,
    }),
  });

  const raw = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
    usage?: { prompt_tokens?: number; completion_tokens?: number };
    error?: { message?: string };
  };

  if (!res.ok) {
    throw new Error(
      raw.error?.message ||
        `로컬 Qwen HTTP ${res.status} — Ollama가 켜져 있고 모델(${cfg.model})이 pull 됐는지 확인하세요.`,
    );
  }

  const text = raw.choices?.[0]?.message?.content?.trim() ?? "";
  if (!text) throw new Error("로컬 Qwen 응답이 비어 있습니다.");

  return {
    text,
    provider: "qwen",
    model: cfg.model,
    inputTokens: raw.usage?.prompt_tokens ?? null,
    outputTokens: raw.usage?.completion_tokens ?? null,
  };
}

async function callProvider(
  id: AiProviderId,
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  switch (id) {
    case "qwen":
      return callQwen(messages);
    case "anthropic":
      return callAnthropic(messages);
    case "openai":
      return callOpenAi(messages);
    case "google":
      return callGoogle(messages);
  }
}

export type CompleteOptions = {
  lane?: AiLane;
  preferredProvider?: AiProviderId | null;
};

/** 레인·업무별 제공자로 호출. 실패 시 같은 레인 내 다음 제공자. */
export async function completeWithBestProvider(
  task: AiTask,
  messages: ChatMessage[],
  options: CompleteOptions = {},
): Promise<AiCompletionResult> {
  const lane = options.lane ?? "auto";
  const order = resolveProviderOrder(task, lane, options.preferredProvider);
  if (order.length === 0) {
    if (lane === "internal") {
      throw new Error(
        "내부 Qwen이 없습니다. Ollama에 qwen 모델을 pull한 뒤 .env.local에 HUB_LOCAL_AI_MODEL=qwen… 를 설정하세요. (Gemma 등 다른 로컬 모델은 쓰지 않습니다.)",
      );
    }
    if (lane === "external") {
      throw new Error(
        "외부 클라우드 API 키가 없습니다. ANTHROPIC_API_KEY / OPENAI_API_KEY / GOOGLE_GENERATIVE_AI_API_KEY 중 하나를 등록하세요.",
      );
    }
    throw new Error(
      "AI가 설정되지 않았습니다. 외부 API 키 또는 내부 HUB_LOCAL_AI_MODEL(qwen…)을 등록하세요.",
    );
  }

  const errors: string[] = [];
  for (const id of order) {
    try {
      return await callProvider(id, messages);
    } catch (err) {
      const message = err instanceof Error ? err.message : "알 수 없는 오류";
      errors.push(`${id}: ${message}`);
    }
  }

  throw new Error(`AI 호출 실패 — ${errors.join(" · ")}`);
}
