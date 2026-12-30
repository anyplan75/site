"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getHubAuthOrigin } from "@/lib/hub/auth-origin";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export type LoginState = {
  error?: string;
  message?: string;
};

function safeNext(path: string | undefined): string {
  if (path && path.startsWith("/") && !path.startsWith("//")) return path;
  return "/hub";
}

/** 이메일·비밀번호 로그인 */
export async function signInWithPassword(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Supabase 시크릿이 아직 없습니다. Cursor Secrets / Vercel env에 URL·Publishable Key를 등록하세요.",
    };
  }

  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = safeNext(String(formData.get("next") ?? "/hub"));

  if (!email || !password) {
    return { error: "이메일과 비밀번호를 입력해 주세요." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: error.message };
  }

  redirect(next);
}

/** 매직 링크(이메일 로그인 링크) 발송 */
export async function signInWithMagicLink(
  _prev: LoginState,
  formData: FormData,
): Promise<LoginState> {
  if (!isSupabaseConfigured()) {
    return {
      error:
        "Supabase 시크릿이 아직 없습니다. Cursor Secrets / Vercel env에 URL·Publishable Key를 등록하세요.",
    };
  }

  const email = String(formData.get("email") ?? "").trim();
  const next = safeNext(String(formData.get("next") ?? "/hub"));

  if (!email) {
    return { error: "이메일을 입력해 주세요." };
  }

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${await getHubAuthOrigin()}/auth/callback?next=${encodeURIComponent(next)}`,
    },
  });

  if (error) {
    return { error: error.message };
  }

  return {
    message: "로그인 링크를 이메일로 보냈습니다. 메일함을 확인해 주세요.",
  };
}
