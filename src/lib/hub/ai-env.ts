/**
 * AI API 키 탐지 — 값은 로그·응답에 넣지 마세요.
 * Vercel / Cursor Secrets 에만 등록.
 * (클라에서 list만 쓰려면 서버에서 넘긴 props를 사용)
 */

import type { AiProviderAvailability } from "@/lib/hub/ai-shared";

export type { AiProviderAvailability, AiProviderId } from "@/lib/hub/ai-shared";

function hasKey(name: string): boolean {
  const v = process.env[name];
  return Boolean(v && v.trim());
}

export function listAiProviders(): AiProviderAvailability[] {
  return [
    {
      id: "anthropic",
      label: "Anthropic",
      configured: hasKey("ANTHROPIC_API_KEY"),
    },
    {
      id: "openai",
      label: "OpenAI",
      configured: hasKey("OPENAI_API_KEY"),
    },
    {
      id: "google",
      label: "Google Gemini",
      configured: hasKey("GOOGLE_GENERATIVE_AI_API_KEY"),
    },
  ];
}

export function isAnyAiProviderConfigured(): boolean {
  return listAiProviders().some((p) => p.configured);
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

/** 시크릿 미등록 시 UI·에러에 쓸 안내 (이름만) */
export const AI_SECRET_NAMES = [
  "ANTHROPIC_API_KEY",
  "OPENAI_API_KEY",
  "GOOGLE_GENERATIVE_AI_API_KEY",
] as const;
