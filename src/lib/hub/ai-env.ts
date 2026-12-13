/**
 * AI API 키·로컬 Qwen 설정 탐지 — 값은 로그·응답에 넣지 마세요.
 * Vercel / Cursor Secrets / .env.local 에만 등록.
 */

import {
  isQwenModelName,
  type AiProviderAvailability,
} from "@/lib/hub/ai-shared";

export type { AiProviderAvailability, AiProviderId } from "@/lib/hub/ai-shared";

function hasKey(name: string): boolean {
  const v = process.env[name];
  return Boolean(v && v.trim());
}

/** 내부 Qwen (Ollama OpenAI 호환). 모델명은 반드시 qwen… */
export type LocalQwenConfig = {
  baseUrl: string;
  model: string;
  apiKey: string | null;
};

export function getLocalQwenConfig(): LocalQwenConfig | null {
  const enabledRaw = process.env.HUB_LOCAL_AI_ENABLED?.trim().toLowerCase();
  const baseRaw =
    process.env.HUB_LOCAL_AI_BASE_URL?.trim() ||
    "http://127.0.0.1:11434/v1";
  const model = process.env.HUB_LOCAL_AI_MODEL?.trim() || "";

  // ENABLED=0/false 면 끔. 모델이 없으면 미설정.
  if (enabledRaw === "0" || enabledRaw === "false" || enabledRaw === "off") {
    return null;
  }
  if (!model) {
    // 명시 활성화만 있고 모델 없으면 미설정
    if (enabledRaw === "1" || enabledRaw === "true" || enabledRaw === "on") {
      return null;
    }
    // 기본: 모델 env가 있을 때만 켬 (ENABLED 생략 가능)
    return null;
  }
  if (!isQwenModelName(model)) {
    return null;
  }

  const baseUrl = baseRaw.replace(/\/+$/, "");
  const apiKey = process.env.HUB_LOCAL_AI_API_KEY?.trim() || null;
  return { baseUrl, model, apiKey };
}

export function isLocalQwenConfigured(): boolean {
  return getLocalQwenConfig() !== null;
}

export function listAiProviders(): AiProviderAvailability[] {
  return [
    {
      id: "qwen",
      label: "내부 Qwen",
      configured: isLocalQwenConfigured(),
      lane: "internal",
    },
    {
      id: "anthropic",
      label: "Anthropic",
      configured: hasKey("ANTHROPIC_API_KEY"),
      lane: "external",
    },
    {
      id: "openai",
      label: "OpenAI",
      configured: hasKey("OPENAI_API_KEY"),
      lane: "external",
    },
    {
      id: "google",
      label: "Google Gemini",
      configured: hasKey("GOOGLE_GENERATIVE_AI_API_KEY"),
      lane: "external",
    },
  ];
}

export function isAnyAiProviderConfigured(): boolean {
  return listAiProviders().some((p) => p.configured);
}

export function isExternalAiConfigured(): boolean {
  return listAiProviders().some((p) => p.lane === "external" && p.configured);
}

export function getAnthropicApiKey(): string | null {
  const v = process.env.ANTHROPIC_API_KEY?.trim();
  return v || null;
}

export function getOpenAiApiKey(): string | null {
  const v = process.env.OPENAI_API_KEY?.trim();
  return v || null;
}

export function getGoogleGenerativeAiApiKey(): string | null {
  const v = process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim();
  return v || null;
}

/** 시크릿·설정 이름만 (값 금지) */
export const AI_SECRET_NAMES = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
  "HUB_LOCAL_AI_MODEL",
  "HUB_LOCAL_AI_BASE_URL",
  "HUB_LOCAL_AI_ENABLED",
] as const;
