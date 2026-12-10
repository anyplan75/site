/**
 * AI 제공자 호출 (fetch만 사용 — 추가 SDK 없음).
 * 업무별로 우선 제공자를 고르고, 없으면 등록된 다른 키로 넘어갑니다.
 */

import {
  getAnthropicApiKey,
  getGoogleGenerativeAiApiKey,
  getOpenAiApiKey,
  type AiProviderId,
} from "@/lib/hub/ai-env";
import type { AiTask } from "@/lib/hub/ai-shared";

export type { AiTask } from "@/lib/hub/ai-shared";

export type AiCompletionResult = {
  text: string;
  provider: AiProviderId;
  model: string;
  inputTokens: number | null;
  outputTokens: number | null;
};

type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

/** 업무별 우선순위 (preferences: 단일 고정 아님) */
const TASK_PROVIDER_ORDER: Record<AiTask, AiProviderId[]> = {
  draft_notice: ["anthropic", "openai", "google"],
  schedule: ["openai", "anthropic", "google"],
  summary: ["google", "openai", "anthropic"],
  chat: ["anthropic", "openai", "google"],
};

const MODELS: Record<AiProviderId, string> = {
  anthropic: "claude-sonnet-4-5",
  openai: "gpt-4o-mini",
  google: "gemini-2.0-flash",
};

function providerConfigured(id: AiProviderId): boolean {
  switch (id) {
    case "anthropic":
      return Boolean(getAnthropicApiKey());
    case "openai":
      return Boolean(getOpenAiApiKey());
    case "google":
      return Boolean(getGoogleGenerativeAiApiKey());
  }
}

export function resolveProviderOrder(task: AiTask): AiProviderId[] {
  return TASK_PROVIDER_ORDER[task].filter(providerConfigured);
}

async function callAnthropic(
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  const key = getAnthropicApiKey()!;
  const model = MODELS.anthropic;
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
  const model = MODELS.openai;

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
  const model = MODELS.google;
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

async function callProvider(
  id: AiProviderId,
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  switch (id) {
    case "anthropic":
      return callAnthropic(messages);
    case "openai":
      return callOpenAi(messages);
    case "google":
      return callGoogle(messages);
  }
}

/** 업무별 우선 제공자로 호출. 실패 시 다음 제공자 시도. */
export async function completeWithBestProvider(
  task: AiTask,
  messages: ChatMessage[],
): Promise<AiCompletionResult> {
  const order = resolveProviderOrder(task);
  if (order.length === 0) {
    throw new Error(
      "AI API 키가 없습니다. Vercel Environment Variables에 ANTHROPIC_API_KEY, OPENAI_API_KEY, GOOGLE_GENERATIVE_AI_API_KEY 중 하나 이상을 등록해 주세요.",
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
